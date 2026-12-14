// EPS : compétences du bulletin proposées d'après les devoirs réellement notés du trimestre (intitulés du carnet).
// Cinq domaines (champs d'apprentissage des programmes du collège et du lycée), une compétence par domaine et par
// niveau, de plus en plus exigeante de la 6e à la terminale (référentiel donné par la Direction). Une ligne n'est
// proposée que si une activité de son domaine a été notée : vitesse et endurance au T1 → seulement la performance.
// Domaine 5 : au lycée, entretien de soi (musculation, course en durée, step) ; au collège, rôles et entretien de soi,
// sans activité propre : proposé à part, à reprendre seulement s'il a été travaillé et évalué.

const fold = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const EPS_DOMAINS = [
  ['PERF', '1. Performance', 'athlétisme, natation'],
  ['MILIEU', '2. Adapter ses déplacements à un milieu', 'course d\'orientation, escalade'],
  ['EXPR', '3. S\'exprimer devant les autres', 'danse, gymnastique, acrosport'],
  ['AFFR', '4. Affrontement', 'sports collectifs, badminton, tennis de table'],
  ['SANTE', '5. Entretenir sa santé', 'musculation, course en durée, step'],
];

// Une ligne par domaine (même ordre que EPS_DOMAINS), par niveau.
export const EPS_LINES = {
  '6e': [
    'Courir, sauter, lancer en cherchant à améliorer sa performance, et la mesurer',
    'Lire un plan simple pour s\'orienter dans un espace connu, en sécurité',
    'Réaliser devant les autres un enchaînement gymnique ou dansé, court et mémorisé',
    'Dans un jeu collectif, faire des choix d\'action simples pour gagner',
    'Tenir les rôles d\'arbitre, d\'observateur et de juge',
  ],
  '5e': [
    'Gérer sa course (vitesse, haies ou demi-fond) en choisissant ses repères',
    'Choisir et suivre un itinéraire adapté à ses capacités (orientation, escalade)',
    'Construire à plusieurs une chorégraphie ou un enchaînement acrobatique en sécurité',
    'En sport collectif ou de raquette, rechercher le gain du match par des choix tactiques simples',
    'S\'échauffer seul en suivant une routine',
  ],
  '4e': [
    'Planifier son effort pour réaliser la meilleure performance possible',
    'Prévoir son itinéraire et l\'adapter en fonction de son déplacement et du milieu',
    'Composer et présenter un enchaînement avec une intention artistique ou esthétique',
    'S\'organiser collectivement en attaque et en défense pour gagner',
    'Observer et conseiller un camarade à partir de critères simples',
  ],
  '3e': [
    'Réaliser sa meilleure performance en gérant son effort, son allure et sa récupération',
    'Réussir un déplacement planifié dans un milieu inhabituel, en sécurité, en lisant le milieu',
    'Réaliser une prestation collective, maîtrisée et originale, devant un public, en jouant les rôles d\'acteur et de juge',
    'Réaliser des actions décisives en situation favorable, en attaque comme en défense, pour gagner',
    'S\'engager dans une pratique physique régulière et connaître ses effets sur la santé',
  ],
  '2de': [
    'Produire et analyser sa performance (athlétisme, natation) pour la stabiliser',
    'Choisir un itinéraire adapté à ses ressources et le réaliser en sécurité (orientation, escalade)',
    'Composer et présenter une prestation artistique ou acrobatique à plusieurs, et la juger',
    'Faire des choix tactiques pour gagner le duel ou le match, et arbitrer',
    'Construire un échauffement adapté à l\'activité pratiquée',
  ],
  '1re': [
    'Planifier et réaliser une épreuve combinée ou une performance, en optimisant ses ressources',
    'S\'engager dans un déplacement de plus en plus complexe et gérer les risques',
    'Créer un projet chorégraphique ou acrobatique et le présenter en assumant ses choix',
    'Identifier le rapport de force et adapter sa stratégie pendant la rencontre',
    'Concevoir une séance d\'entretien de soi (musculation, course en durée, step) selon un objectif personnel',
  ],
  Tle: [
    'Atteindre sa meilleure performance grâce à une préparation et une stratégie personnelles',
    'Réussir un parcours planifié à son meilleur niveau, en autonomie et en sécurité',
    'Présenter un projet artistique ou acrobatique abouti et porteur de sens',
    'Mener une stratégie collective ou individuelle pour faire basculer le rapport de force',
    'Concevoir et réaliser un programme d\'entraînement durable pour sa santé et sa forme',
  ],
};

/** Ligne du référentiel pour un niveau de classe (« 1re STMG » → 1re, « Tle G » → Tle). */
export const epsLevel = (level) => { const l = String(level ?? ''); return l.startsWith('1re') ? '1re' : l.startsWith('Tle') ? 'Tle' : EPS_LINES[l] ? l : null; };
const isLycee = (lv) => ['2de', '1re', 'Tle'].includes(lv);

// Activités reconnues dans les intitulés des devoirs : [libellé, domaine, mots]
export const EPS_ACTIVITIES = [
  ['Course d\'orientation', 'MILIEU', /orientation/],
  ['Escalade', 'MILIEU', /escalade|grimpe/],
  ['Course en durée', 'SANTE', /course (de|en) duree/], // lycée : entretien de soi ; collège : performance
  ['Vitesse', 'PERF', /vitesse|sprint|\b(30|40|50|60|80|100) ?m\b|relais|haies/],
  ['Endurance / demi-fond', 'PERF', /endurance|demi[- ]?fond|cross(?!fit)|criss|\b(800|1 ?000|1 ?500|3 ?000) ?m\b|cooper|vma|luc leger/],
  ['Sauts', 'PERF', /saut|longueur|hauteur|triple|multibond/],
  ['Lancers', 'PERF', /lancer|poids|javelot|disque|vortex/],
  ['Athlétisme', 'PERF', /athle|epreuve combinee|triathlon|pentathlon/],
  ['Natation', 'PERF', /natation|nage|nager|piscine/],
  ['Danse', 'EXPR', /danse|choregraph|cirque/],
  ['Gymnastique / acrosport', 'EXPR', /gym|acrosport|acrobat|agres/],
  ['Basket-ball', 'AFFR', /basket/],
  ['Handball', 'AFFR', /handball|\bhand\b/],
  ['Football', 'AFFR', /foot|futsal/],
  ['Volley-ball', 'AFFR', /volley/],
  ['Rugby / ultimate', 'AFFR', /rugby|ultimate/],
  ['Badminton', 'AFFR', /badminton|badm/],
  ['Tennis de table', 'AFFR', /tennis de table|ping/],
  ['Sports de combat', 'AFFR', /lutte|judo|boxe/],
  ['Musculation', 'SANTE', /muscu|renforcement|crossfit|preparation physique/],
  ['Step', 'SANTE', /\bstep\b/],
];

/** Activités notées (titre, thèmes et type des devoirs), avec leur domaine pour ce niveau. */
export function epsActivitiesOf(evaluations = [], level) {
  const lycee = isLycee(epsLevel(level));
  const text = evaluations.map((e) => fold([e.title, e.type, ...(e.themes ?? [])].join(' ')));
  return EPS_ACTIVITIES.filter(([, , re]) => text.some((t) => re.test(t)))
    .map(([label, domain]) => ({ label, domain: domain === 'SANTE' && !lycee && label === 'Course en durée' ? 'PERF' : domain }));
}

/**
 * Compétences proposées : une ligne par domaine dont une activité a été notée, au niveau de la classe.
 * `roles` : au collège, la 5e ligne (rôles, entretien de soi), à reprendre seulement si elle a été travaillée.
 */
export function epsCompetenciesFor(evaluations, level) {
  const lv = epsLevel(level); if (!lv) return { groups: [], roles: null };
  const acts = epsActivitiesOf(evaluations, level);
  const groups = EPS_DOMAINS.map(([id, label], i) => ({ id, label, activities: acts.filter((a) => a.domain === id).map((a) => a.label), items: [EPS_LINES[lv][i]] }))
    .filter((g) => g.activities.length);
  const roles = !isLycee(lv) ? EPS_LINES[lv][4] : null;
  return { groups, roles };
}

export const isEps = (subject) => /^(e\.? ?p\.? ?s\b|education physique|sport)/.test(fold(subject).trim());
