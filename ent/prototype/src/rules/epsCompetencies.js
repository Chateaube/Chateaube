// EPS : compétences proposées d'après les devoirs réellement notés du trimestre (intitulés du carnet).
// Un trimestre noté en vitesse et endurance ne propose que vitesse et endurance ; endurance et basket, que ces deux-là.
// Formulations tirées des programmes officiels : attendus de fin de cycle 3 (6e) et de cycle 4 (5e, 4e, 3e) par champ
// d'apprentissage ; attendus de fin de lycée (AFL) en voie générale et technologique (2de, 1re, Tle).
// Le niveau rend la compétence plus exigeante : réaliser (6e) → gérer et ajuster (cycle 4) → optimiser et analyser (lycée).

const fold = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Collège cycle 3, collège cycle 4 ou lycée. */
export const epsBand = (level) => (/^6/.test(level ?? '') ? 'C3' : /^[543]e/.test(level ?? '') ? 'C4' : 'LYCEE');

const collective = (sport, verb = 'marquer') => ({
  C3: [`${sport} : s'organiser avec ses partenaires pour faire progresser le ballon et ${verb}`, `${sport} : respecter les règles, l'arbitre, ses partenaires et ses adversaires`],
  C4: [`${sport} : réaliser des actions décisives en situation favorable pour ${verb}`, `${sport} : défendre en équipe et tenir un rôle d'arbitre ou d'observateur`],
  LYCEE: [`${sport} : faire des choix tactiques pour faire basculer le rapport de force et ${verb}`, `${sport} : se préparer et s'organiser collectivement pour être efficace pendant le match`],
});

// [clé, libellé, mots des intitulés de devoirs, compétences par niveau]
export const EPS_ACTIVITIES = [
  ['VITESSE', 'Vitesse', /vitesse|sprint|\b(30|40|50|60|80|100) ?m\b|relais|haies/, {
    C3: ['Vitesse : courir vite sur une distance courte en réagissant au signal de départ', 'Vitesse : mesurer son temps et chercher à l\'améliorer'],
    C4: ['Vitesse : produire sa vitesse maximale du départ jusqu\'à l\'arrivée', 'Vitesse : utiliser des repères (départ, foulée, regard) pour améliorer son temps'],
    LYCEE: ['Vitesse : réaliser sa meilleure performance à une échéance donnée', 'Vitesse : analyser sa course (départ, mise en action, maintien de la vitesse) pour progresser'],
  }],
  ['ENDURANCE', 'Endurance', /endurance|demi[- ]?fond|course (de|en) duree|\b(800|1 ?000|1 ?500|3 ?000) ?m\b|cooper|vma|leger/, {
    C3: ['Endurance : courir longtemps à une allure régulière, sans s\'arrêter', 'Endurance : respecter l\'allure ou le temps de course prévu'],
    C4: ['Endurance : gérer son effort pour tenir une allure choisie sur la durée', 'Endurance : utiliser ses sensations et ses temps de passage pour ajuster son allure'],
    LYCEE: ['Endurance : réaliser sa meilleure performance en gérant son allure', 'Endurance : construire et suivre un projet d\'allure à partir de sa VMA'],
  }],
  ['SAUTS', 'Sauts', /saut|longueur|hauteur|triple|multibond/, {
    C3: ['Sauts : enchaîner une course d\'élan et une impulsion pour sauter le plus loin ou le plus haut possible'],
    C4: ['Sauts : régler sa course d\'élan et son impulsion pour améliorer sa performance'],
    LYCEE: ['Sauts : optimiser sa course d\'élan, son impulsion et sa réception pour réaliser sa meilleure performance'],
  }],
  ['LANCERS', 'Lancers', /lancer|poids|javelot|disque|vortex|balle de hockey/, {
    C3: ['Lancers : lancer loin en coordonnant les actions de ses jambes et de son bras'],
    C4: ['Lancers : utiliser un élan et un placement efficaces pour lancer plus loin'],
    LYCEE: ['Lancers : optimiser l\'élan et la trajectoire pour réaliser sa meilleure performance'],
  }],
  ['BASKET', 'Basket-ball', /basket/, collective('Basket-ball')],
  ['HAND', 'Handball', /hand/, collective('Handball')],
  ['FOOT', 'Football', /foot|futsal/, collective('Football')],
  ['VOLLEY', 'Volley-ball', /volley/, {
    C3: ['Volley-ball : renvoyer le ballon dans le camp adverse en se plaçant sous la trajectoire', 'Volley-ball : respecter les règles, l\'arbitre, ses partenaires et ses adversaires'],
    C4: ['Volley-ball : construire l\'attaque à plusieurs pour marquer le point', 'Volley-ball : tenir un rôle d\'arbitre ou d\'observateur'],
    LYCEE: ['Volley-ball : faire des choix tactiques pour faire basculer le rapport de force et marquer le point', 'Volley-ball : s\'organiser collectivement pour être efficace pendant le match'],
  }],
  ['RAQUETTE', 'Badminton / tennis de table', /badminton|tennis|ping/, {
    C3: ['Raquette : renvoyer le volant ou la balle pour mettre l\'adversaire en difficulté'],
    C4: ['Raquette : varier la longueur et la direction de ses frappes pour gagner le point'],
    LYCEE: ['Raquette : construire le point et adapter sa stratégie à l\'adversaire pour gagner'],
  }],
  ['NATATION', 'Natation', /natation|nage|nager|piscine/, {
    C3: ['Natation : nager en sécurité sans appui et sans aide (savoir-nager)'],
    C4: ['Natation : nager longtemps ou vite en organisant sa respiration et ses actions motrices'],
    LYCEE: ['Natation : réaliser sa meilleure performance en gérant son effort et sa nage'],
  }],
  ['GYM', 'Gymnastique / acrosport', /gym|acrosport|acrobat|agres/, {
    C3: ['Gymnastique : réaliser un enchaînement d\'éléments maîtrisés devant les autres'],
    C4: ['Gymnastique : composer et présenter un enchaînement en maîtrisant les éléments et la sécurité'],
    LYCEE: ['Gymnastique : réaliser une prestation acrobatique maîtrisée, construite pour être appréciée et jugée'],
  }],
  ['DANSE', 'Danse / arts du cirque', /danse|cirque|choregraph/, {
    C3: ['Danse : créer et présenter une courte chorégraphie devant les autres'],
    C4: ['Danse : composer une chorégraphie à plusieurs pour exprimer une intention'],
    LYCEE: ['Danse : réaliser une prestation artistique construite pour émouvoir et être appréciée'],
  }],
  ['MUSCU', 'Préparation physique', /muscu|renforcement|circuit|step|preparation physique|crossfit/, {
    C3: ['Préparation physique : réaliser des exercices de renforcement en respectant les consignes de sécurité'],
    C4: ['Préparation physique : réaliser un programme d\'exercices adapté à ses capacités'],
    LYCEE: ['Préparation physique : concevoir et réguler son entraînement pour obtenir les effets recherchés'],
  }],
];

/** Activités reconnues dans les intitulés des devoirs notés (titre, thèmes, type). */
export function epsActivitiesOf(evaluations = []) {
  const text = evaluations.map((e) => fold([e.title, e.type, ...(e.themes ?? [])].join(' ')));
  return EPS_ACTIVITIES.filter(([, , re]) => text.some((t) => re.test(t)));
}

/** Compétences proposées : seulement celles des activités notées, au niveau de la classe. */
export function epsCompetenciesFor(evaluations, level) {
  const band = epsBand(level);
  return epsActivitiesOf(evaluations).map(([id, label, , by]) => ({ id, label, items: by[band] }));
}

export const isEps = (subject) => /^(eps|education physique)/.test(fold(subject));
