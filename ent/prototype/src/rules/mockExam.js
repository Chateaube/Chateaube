// Examens blancs « comme à l'examen ». L'école présente ses élèves en candidats individuels (établissement
// hors contrat) : pas de contrôle continu ; il est remplacé par des « évaluations ponctuelles » en fin de 1re
// et en fin de Terminale (même liste de matières, notées une fois chacune). Structure vérifiée sur de vrais
// relevés (bac 2026, pré-bac 2026, DNB 2026) : histoire-géographie et EMC sont deux notes séparées.
// - Brevet blanc (3e) : épreuves écrites des candidats libres, coef. 2 chacune ; en sciences, trois notes
//   (physique-chimie, SVT, technologie) sont affichées, seules les deux meilleures comptent.
// - Épreuves de 1re blanches : épreuves anticipées (français écrit et oral, mathématiques) et épreuves
//   passées en fin de 1re (spécialité abandonnée, histoire-géographie-EMC, langues, enseignement
//   scientifique ou mathématiques en STMG).
// - Bac blanc (Terminale) : philosophie, spécialités, grand oral et épreuves de Terminale.
// Coefficients de la session 2027 (sur 100) : épreuves anticipées 12 (français 5 + 5, mathématiques 2) ;
// grand oral 8 en générale, 12 en STMG ; les épreuves hors spécialités (40 au total) sont réparties entre
// la 1re et la Terminale. Modifiables par la Direction si les textes changent.

const P = (id, label, coef, subject, extra = {}) => ({ id, label, coef, subject, ...extra });
const SCIENCES = P('SCI', 'Sciences (les 2 meilleures notes sur 3)', 2, 'Sciences', {
  bestOf: 2, subs: [{ id: 'PC', label: 'Physique-chimie' }, { id: 'SVT', label: 'SVT' }, { id: 'TECH', label: 'Technologie' }] });

export const EXAMS = {
  DNB: { label: 'Brevet blanc', official: 'Diplôme national du brevet (candidat libre)', levels: /^3e/, parts: [
    P('FR', 'Français', 2, 'Français'), P('MA', 'Mathématiques', 2, 'Mathématiques'),
    P('HG', 'Histoire-géographie', 1.5, 'Histoire-géographie'), P('EMC', 'Enseignement moral et civique', 0.5, 'EMC'), SCIENCES, P('ANG', 'Anglais (écrit)', 2, 'Anglais')] },
  PREMIERE_G: { label: 'Épreuves de 1re blanches', official: 'Baccalauréat général — épreuves de 1re', levels: /^1re G/, parts: [
    P('FR_E', 'Français — écrit', 5, 'Français'), P('FR_O', 'Français — oral', 5, 'Français'), P('MA_EA', 'Mathématiques (épreuve anticipée)', 2, 'Mathématiques'),
    P('SPE_AB', 'Spécialité abandonnée en fin de 1re', 8, 'Spécialité'), P('HG', 'Histoire-géographie', 3, 'Histoire-géographie'), P('EMC', 'Enseignement moral et civique', 1, 'EMC'),
    P('ES', 'Enseignement scientifique', 3, 'Enseignement scientifique'), P('LVA', 'Langue vivante A (anglais)', 3, 'Anglais'), P('LVB', 'Langue vivante B (espagnol)', 3, 'Espagnol')] },
  PREMIERE_STMG: { label: 'Épreuves de 1re blanches', official: 'Baccalauréat STMG — épreuves de 1re', levels: /^1re STMG/, parts: [
    P('FR_E', 'Français — écrit', 5, 'Français'), P('FR_O', 'Français — oral', 5, 'Français'), P('MA_EA', 'Mathématiques (épreuve anticipée)', 2, 'Mathématiques'),
    P('SGN', 'Sciences de gestion et numérique — étude de gestion (fin de 1re)', 8, 'Sciences de gestion et numérique'), P('HG', 'Histoire-géographie', 3, 'Histoire-géographie'), P('EMC', 'Enseignement moral et civique', 1, 'EMC'),
    P('MA', 'Mathématiques', 3, 'Mathématiques'), P('LVA', 'Langue vivante A (anglais)', 3, 'Anglais'), P('LVB', 'Langue vivante B (espagnol)', 3, 'Espagnol')] },
  BAC_G: { label: 'Bac blanc', official: 'Baccalauréat général', levels: /^Terminale G/, first: 'PREMIERE_G', parts: [
    P('PHI', 'Philosophie', 8, 'Philosophie'), P('SPE1', 'Spécialité 1', 16, 'Spécialité'), P('SPE2', 'Spécialité 2', 16, 'Spécialité'), P('GO', 'Grand oral', 8, 'Grand oral'),
    P('HG', 'Histoire-géographie', 3, 'Histoire-géographie'), P('EMC', 'Enseignement moral et civique', 1, 'EMC'), P('ES', 'Enseignement scientifique', 3, 'Enseignement scientifique'),
    P('LVA', 'Langue vivante A (anglais)', 3, 'Anglais'), P('LVB', 'Langue vivante B (espagnol)', 3, 'Espagnol'), P('EPS', 'Éducation physique et sportive', 6, 'EPS')] },
  BAC_STMG: { label: 'Bac blanc', official: 'Baccalauréat technologique STMG', levels: /^Terminale STMG/, first: 'PREMIERE_STMG', parts: [
    P('PHI', 'Philosophie', 4, 'Philosophie'), P('MSGN', 'Management, sciences de gestion et numérique — mercatique', 16, 'Management'), P('DE', 'Droit et économie', 16, 'Droit et économie'),
    P('GO', 'Grand oral', 12, 'Grand oral'), P('HG', 'Histoire-géographie', 3, 'Histoire-géographie'), P('EMC', 'Enseignement moral et civique', 1, 'EMC'), P('MA', 'Mathématiques', 3, 'Mathématiques'),
    P('LVA', 'Langue vivante A (anglais)', 3, 'Anglais'), P('LVB', 'Langue vivante B (espagnol)', 3, 'Espagnol'), P('EPS', 'Éducation physique et sportive', 6, 'EPS')] },
};

/*
 * Situation d'un élève de Terminale à l'examen (choisie par la Direction, onglet « Notes de 1re ») :
 * - NORMAL : notes officielles de 1re (relevé de juin) + épreuves de Terminale ;
 * - REDOUBLANT : redoublant(e) de Terminale dans la même voie : il (elle) garde ses notes de 1re et n'a pas
 *   d'épreuve anticipée de mathématiques (créée à la session 2026, après sa 1re) : coefficient retiré du total ;
 * - TOUT_EN_TLE : changement de voie (ex. générale → STMG) : toutes les épreuves de la nouvelle voie sont passées
 *   en fin de Terminale, sauf les mathématiques anticipées (dispense) ; au bac blanc, les épreuves de 1re sont
 *   donc notées comme les autres (notes rangées à part : P1_…).
 */
export const SITUATIONS = {
  NORMAL: { label: 'Parcours habituel', option: 'Habituel', short: '' },
  REDOUBLANT: { label: 'Redoublant(e) — dispensé(e) des mathématiques anticipées', option: 'Redoublant(e), sans maths anticipées', short: 'Redoublant(e)',
    note: 'Redoublant(e) de Terminale : dispensé(e) de l\'épreuve anticipée de mathématiques (épreuve créée à la session 2026) ; son coefficient est retiré du total.' },
  TOUT_EN_TLE: { label: 'Changement de voie — toutes les épreuves en Terminale', option: 'Changement de voie, tout en Tle', short: 'Changement de voie',
    note: 'Changement de voie : les épreuves de 1re de la nouvelle voie sont passées en fin de Terminale ; dispensé(e) de l\'épreuve anticipée de mathématiques, dont le coefficient est retiré du total.' },
};
export const situationOf = (situations, student) => (SITUATIONS[situations?.[student]] ? situations[student] : 'NORMAL');
export const dispensedOf = (situation) => (situation === 'REDOUBLANT' || situation === 'TOUT_EN_TLE' ? ['MA_EA'] : []);
/** Épreuves de 1re passées au bac blanc par un élève qui change de voie (sans les mathématiques anticipées). */
export const firstInTle = (kind) => (EXAMS[kind]?.first ? EXAMS[EXAMS[kind].first].parts.filter((p) => p.id !== 'MA_EA').map((p) => ({ ...p, id: `P1_${p.id}`, inFirst: p.id })) : []);
/** Épreuves notées au bac blanc pour cet élève : celles de Terminale, plus celles de 1re s'il change de voie. */
export const blancPartsFor = (kind, situation) => [...EXAMS[kind].parts, ...(isBac(kind) && situation === 'TOUT_EN_TLE' ? firstInTle(kind) : [])];

export const examsForClass = (cls) => Object.entries(EXAMS).filter(([, e]) => e.levels.test(cls)).map(([k]) => k);
export const bacKindOf = (cls) => (/STMG/.test(cls) ? 'BAC_STMG' : 'BAC_G');
export const isBac = (kind) => kind === 'BAC_G' || kind === 'BAC_STMG';

export function mention(avg) {
  if (avg == null) return '';
  if (avg >= 18) return 'Très bien avec félicitations du jury';
  if (avg >= 16) return 'Très bien';
  if (avg >= 14) return 'Bien';
  if (avg >= 12) return 'Assez bien';
  return '';
}

/** Résultat indicatif. Bac : 10 admis, 8 à 10 second groupe (oral de rattrapage) ; brevet : 10 admis. */
export function decision(avg, kind) {
  if (avg == null) return '';
  if (avg >= 10) return 'Admis';
  if (kind !== 'DNB' && avg >= 8) return 'Second groupe';
  return 'Non admis';
}

const round2 = (x) => Math.round(x * 100) / 100;
const num = (v) => (v === 'ABS' ? 0 : v);
export const validMark = (v) => v === 'ABS' || (typeof v === 'number' && v >= 0 && v <= 20);

/** Note d'une épreuve ; épreuve à sous-notes (sciences) : une fois les trois notes saisies, moyenne des
 *  `bestOf` meilleures. null si incomplète. */
export function partMark(p, marks = {}) {
  if (!p.subs) return marks[p.id] ?? null;
  const got = p.subs.map((s) => marks[s.id]).filter((v) => v != null && v !== '').map(num).sort((a, b) => b - a);
  if (got.length < p.subs.length) return null;
  return round2(got.slice(0, p.bestOf).reduce((a, b) => a + b, 0) / p.bestOf);
}
/** Sous-notes retenues (les meilleures) pour l'affichage. */
export function keptSubs(p, marks = {}) {
  return p.subs.map((s) => ({ ...s, mark: marks[s.id] })).filter((s) => s.mark != null).sort((a, b) => num(b.mark) - num(a.mark)).slice(0, p.bestOf).map((s) => s.id);
}

/** parts : [{ id, label, coef }], marks : { [id]: note sur 20 | 'ABS' }. Absence = 0.
 *  skip : épreuves non évaluées lors de cet examen blanc (pas encore prêtes, ex. oral de français) :
 *  ni manquantes, ni dans la moyenne ; elles restent affichées « non évaluée ». */
export function examResult(allParts, marks, skip = []) {
  let points = 0; let coefs = 0; const missing = [];
  const parts = allParts.filter((p) => !skip.includes(p.id));
  parts.forEach((p) => {
    const v = partMark(p, marks ?? {});
    if (v == null || v === '') { missing.push(p.label); return; }
    points += num(v) * p.coef; coefs += p.coef;
  });
  const total = parts.reduce((s, p) => s + p.coef, 0);
  return { points: round2(points), maxPoints: coefs * 20, complete: !missing.length, missing, average: coefs ? round2(points / coefs) : null, totalCoef: total,
    skipped: allParts.filter((p) => skip.includes(p.id)).map((p) => p.label) };
}

/**
 * Projection au bac (Terminale, sur 100) : notes OFFICIELLES de 1re (épreuves anticipées et épreuves de fin
 * de 1re) + dernier bac blanc pour les épreuves de Terminale.
 * - acquis : points officiels de 1re ;
 * - à obtenir : moyenne nécessaire aux épreuves de Terminale pour 10, 12, 14 et 16 (null : hors d'atteinte) ;
 * - bac blanc : moyenne pondérée des épreuves de Terminale, à comparer ;
 * - projection : moyenne au bac si l'élève refait ses notes du bac blanc.
 */
export function bacProjection(kind, { official = {}, blanc = {}, situation = 'NORMAL' }) {
  const dispensed = dispensedOf(situation);
  const allTle = situation === 'TOUT_EN_TLE';
  const first = EXAMS[EXAMS[kind].first].parts.filter((p) => !dispensed.includes(p.id));
  const finals = blancPartsFor(kind, situation);
  official = official ?? {}; blanc = blanc ?? {};
  const rows = [
    ...(allTle ? [] : first.map((p) => ({ ...p, mark: official[p.id] == null ? null : num(official[p.id]), source: 'Officielle (1re)' }))),
    ...finals.map((p) => ({ ...p, mark: blanc[p.id] == null || blanc[p.id] === '' ? null : num(blanc[p.id]), source: 'Bac blanc' })),
  ];
  const total = rows.reduce((s, r) => s + r.coef, 0); // 100 (98 sans les mathématiques anticipées)
  const acquiredRows = rows.filter((r) => r.source !== 'Bac blanc' && r.mark != null);
  const acquired = acquiredRows.reduce((s, r) => s + r.mark * r.coef, 0);
  const acquiredCoef = acquiredRows.reduce((s, r) => s + r.coef, 0);
  const remainingCoef = total - acquiredCoef;
  const needed = Object.fromEntries([10, 12, 14, 16].map((t) => {
    const v = remainingCoef ? (t * total - acquired) / remainingCoef : null;
    return [t, v == null ? null : v <= 0 ? 0 : v > 20 ? null : round2(v)];
  }));
  const blancResult = examResult(finals, blanc);
  const known = rows.filter((r) => r.mark != null);
  const knownCoef = known.reduce((s, r) => s + r.coef, 0);
  const projected = knownCoef ? round2(known.reduce((s, r) => s + r.mark * r.coef, 0) / knownCoef) : null;
  return { rows, total, acquired: round2(acquired), acquiredCoef, acquiredAverage: acquiredCoef ? round2(acquired / acquiredCoef) : null, remainingCoef, needed,
    blancAverage: blancResult.average, projected, complete: knownCoef === total, mention: mention(projected), decision: decision(projected, kind) };
}

/** Coefficient proposé au professeur pour compter l'examen blanc dans son carnet : au-dessus de ses autres évaluations. */
export const suggestedCoef = (evaluations = []) => Math.max(1, ...evaluations.map((e) => Number(e.coef) || 1)) + 1;

/**
 * Relevé COMPLET d'un bac blanc de Terminale, comme le relevé officiel : les notes officielles de 1re (déjà
 * acquises) puis les notes du bac blanc, avec les points (note × coefficient) et le total sur 100.
 * Un 16 coefficient 4 ne compense pas un 2 coefficient 16 : la colonne des points le montre.
 */
export function fullBacTranscript(kind, { official = {}, blanc = {}, skip = [], situation = 'NORMAL' }) {
  const dispensed = dispensedOf(situation);
  const allTle = situation === 'TOUT_EN_TLE';
  const section = (title, allParts, marks, source) => {
    const parts = source === 'BLANC' ? allParts.filter((p) => !skip.includes(p.id)) : allParts;
    const rows = parts.map((p) => {
      const v = partMark(p, marks ?? {});
      const mark = v == null || v === '' ? null : v;
      return { ...p, mark, points: mark == null ? null : round2(num(mark) * p.coef), source };
    });
    const known = rows.filter((r) => r.mark != null);
    return { title, rows, coef: parts.reduce((t, p) => t + p.coef, 0), points: round2(known.reduce((t, r) => t + r.points, 0)), missing: rows.filter((r) => r.mark == null).map((r) => r.label) };
  };
  const firstParts = allTle ? firstInTle(kind) : EXAMS[EXAMS[kind].first].parts.filter((p) => !dispensed.includes(p.id));
  const first = allTle ? section('Épreuves de 1re — passées en fin de Terminale (bac blanc)', firstParts, blanc, 'BLANC')
    : section('Épreuves de 1re — notes officielles (relevé de juin)', firstParts, official, 'OFFICIEL');
  // épreuve dont l'élève est dispensé : affichée « Dispensé(e) », hors du total et jamais « manquante »
  first.rows.push(...EXAMS[EXAMS[kind].first].parts.filter((p) => dispensed.includes(p.id)).map((p) => ({ ...p, mark: null, points: null, dispensed: true })));
  const final = section('Épreuves de Terminale — bac blanc', EXAMS[kind].parts, blanc, 'BLANC');
  const rows = [...first.rows, ...final.rows].filter((r) => r.mark != null);
  const coef = rows.reduce((t, r) => t + r.coef, 0);
  const points = round2(rows.reduce((t, r) => t + r.points, 0));
  const average = coef ? round2(points / coef) : null;
  const complete = !first.missing.length && !final.missing.length;
  return { sections: [first, final], total: first.coef + final.coef, coef, points, average, complete, officialMissing: !allTle && first.missing.length === firstParts.length,
    decision: complete ? decision(average, kind) : '', mention: complete ? mention(average) : '', note: SITUATIONS[situation]?.note ?? '' };
}

const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** En-têtes du modèle Excel des notes officielles de 1re : l'élève, puis une colonne par épreuve. */
export const officialHeaders = (kind) => ['Élève (NOM Prénom)', ...EXAMS[EXAMS[kind].first].parts.map((p) => `${p.label} (coef. ${p.coef})`)];

/**
 * Import des notes officielles de 1re (relevé de juin) depuis le modèle Excel : une ligne par élève.
 * Colonnes reconnues par le libellé exact de l'épreuve (accents, majuscules et « (coef. n) » ignorés). Note vide : non saisie.
 */
export function importOfficial(rows, kind, students) {
  const parts = EXAMS[EXAMS[kind].first].parts;
  const official = {}; const errors = [];
  rows.forEach((r) => {
    const keys = Object.keys(r).filter((k) => k !== 'line');
    const nameKey = keys.find((k) => /^eleve|^nom/.test(norm(k)));
    const name = String(r[nameKey] ?? '').trim();
    const student = students.find((s) => norm(s) === norm(name));
    if (!student) { errors.push(`Ligne ${r.line} : élève « ${name} » introuvable dans la classe.`); return; }
    const marks = {};
    parts.forEach((p) => {
      const head = (h) => norm(String(h).replace(/\(coef[^)]*\)/i, ''));
      const k = keys.find((h) => head(h) === norm(p.label) || head(h) === norm(p.id));
      const raw = String(r[k] ?? '').trim().replace(',', '.');
      if (!raw) return;
      const v = /^abs/i.test(raw) ? 'ABS' : Number(raw);
      if (!validMark(v)) { errors.push(`Ligne ${r.line} : ${p.label} « ${raw} » n'est pas une note sur 20.`); return; }
      marks[p.id] = v;
    });
    official[student] = marks;
  });
  return { official, errors };
}

/*
 * Notes en classe → épreuves du bac : la moyenne de l'élève dans chaque matière de Terminale, rangée sous
 * l'épreuve correspondante (spécialités dans l'ordre de l'élève ; grand oral : pas de note en classe).
 * subjectAvgs : [{ label: matière du carnet, avg }] ; specialties : codes de l'élève (MATHS, PC, SVT…).
 * Sert à une seconde projection : « si l'examen ressemblait à tes notes en classe ».
 */
const foldP = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const SPE_RE = { MATHS: /math/, PC: /physique/, SVT: /svt|vie et de la terre/, SES: /economiques et sociales|\bses\b/ };
const PART_RE = { PHI: /philo/, HG: /^histoire/, EMC: /^emc$|moral et civique/, ES: /enseignement scientifique/, LVA: /anglais/, LVB: /espagnol/,
  EPS: /^eps$|physique et sportive/, MSGN: /management/, DE: /droit/, MA: /^math/ };
export function classMarksFor(kind, subjectAvgs = [], specialties = [], situation = 'NORMAL') {
  const rows = subjectAvgs.filter((r) => r?.avg != null).map((r) => ({ f: foldP(r.label), avg: r.avg }));
  const out = {};
  for (const p of blancPartsFor(kind, situation)) {
    const id = p.inFirst ?? p.id;
    let row = null;
    if (id === 'SPE1' || id === 'SPE2') {
      const re = SPE_RE[specialties[id === 'SPE1' ? 0 : 1]];
      row = re && rows.find((r) => re.test(r.f));
    } else if (PART_RE[id]) row = rows.find((r) => PART_RE[id].test(r.f));
    if (row) out[p.id] = Math.round(row.avg * 100) / 100;
  }
  return out;
}

/** Résumé envoyé à un élève de Terminale (portail) : notes de 1re acquises, bac blanc, notes en classe. */
export function bacSummary(kind, { official, blanc, classMarks, situation = 'NORMAL' }) {
  const b = bacProjection(kind, { official, blanc, situation });
  const c = bacProjection(kind, { official, blanc: classMarks, situation });
  return {
    acquiredAverage: b.acquiredAverage, acquiredCoef: b.acquiredCoef, total: b.total, needed: b.needed,
    blancAverage: b.blancAverage, projectedBlanc: b.blancAverage == null ? null : b.projected,
    classAverage: c.blancAverage, projectedClass: c.blancAverage == null ? null : c.projected,
    parts: blancPartsFor(kind, situation).map((p) => ({ label: p.label, coef: p.coef,
      blanc: blanc?.[p.id] == null || blanc[p.id] === '' ? null : blanc[p.id], classe: classMarks?.[p.id] ?? null })),
  };
}

/**
 * Coefficient au bac d'une matière du bulletin (repère pour le conseil de classe de 1re et Terminale ; la
 * moyenne générale du bulletin reste non pondérée). Mêmes coefficients que les examens blancs ci-dessus.
 * 1re générale : une spécialité compte 8 si elle est abandonnée en fin de 1re, 16 si elle est gardée.
 * 1re STMG : management et droit-économie sont évalués en Terminale (pas de coefficient en 1re) ;
 * mathématiques : 3 (fin de 1re) + 2 (épreuve anticipée).
 */
const COEF_TABLES = {
  TLE_G: [[/physique et sportive|^eps$/, 6], [/philo/, 8], [/math|physique|svt|vie et de la terre|economiques et sociales|\bses\b/, 16], [/histoire/, 3], [/^emc$|moral et civique/, 1],
    [/enseignement scientifique/, 3], [/anglais/, 3], [/espagnol/, 3]],
  TLE_STMG: [[/physique et sportive|^eps$/, 6], [/philo/, 4], [/management|msgn|mercatique/, 16], [/droit|economie/, 16], [/histoire/, 3], [/^emc$|moral et civique/, 1],
    [/math/, 3], [/anglais/, 3], [/espagnol/, 3]],
  // mathématiques du tronc commun : épreuve anticipée (coef. 2)
  '1RE_G': [[/physique et sportive|^eps$/, null], [/^fran/, 10], [/^math/, 2], [/math|physique|svt|vie et de la terre|economiques et sociales|\bses\b/, '8 ou 16'], [/histoire/, 3], [/^emc$|moral et civique/, 1],
    [/enseignement scientifique/, 3], [/anglais/, 3], [/espagnol/, 3]],
  '1RE_STMG': [[/physique et sportive|^eps$/, null], [/^fran/, 10], [/sciences de gestion|\bsgn\b/, 8], [/management|droit|economie/, null], [/histoire/, 3], [/^emc$|moral et civique/, 1],
    [/math/, '3 + 2'], [/anglais/, 3], [/espagnol/, 3]],
};
export function bacCoefFor(cls, subject) {
  const c = String(cls ?? '');
  const table = /^(terminale|tle)/i.test(c) ? (/stmg/i.test(c) ? 'TLE_STMG' : 'TLE_G') : /^1(re|ère)/i.test(c) ? (/stmg/i.test(c) ? '1RE_STMG' : '1RE_G') : null;
  if (!table) return null;
  const f = String(subject ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  return COEF_TABLES[table].find(([re]) => re.test(f))?.[1] ?? null;
}
