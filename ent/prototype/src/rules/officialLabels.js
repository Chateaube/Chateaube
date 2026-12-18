// Intitulés officiels des matières sur le bulletin (comme dans un lycée français), choisis par la Direction
// (décembre 2026). Seul le nom affiché change : carnets, notes et réglages gardent le nom de l'ENT.
// Parties obligatoires : en Terminale STMG, « Droit et économie » (un seul carnet, une appréciation) demande
// 4 notes de droit et 4 d'économie ; en STMG, l'anglais demande au moins une note d'ETLV (le reste : anglais).
import { activeSite } from '../site.js';

const fold = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const isCollege = (cls) => /^(6|5|4|3)e/.test(String(cls ?? ''));
const isStmg = (cls) => /stmg/i.test(String(cls ?? ''));
const isTleStmg = (cls) => /^terminale/i.test(String(cls ?? '')) && isStmg(cls);

/** Matière « Droit et économie » de Terminale STMG (enregistrée « Économie » dans l'ENT). À Tana, droit et économie restent deux matières. */
export const isDroitEco = (subject, cls, site = activeSite()) => site !== 'TANA' && isTleStmg(cls) && /^(economie|droit et economie|eco[\s-]*droit)$/.test(fold(subject));

export function officialLabel(subject, cls, site = activeSite()) {
  const s = fold(subject);
  // classe inconnue : seulement les noms qui ne dépendent pas de la classe
  if (!cls && /^(anglais|espagnol|economie|msgn|management, sciences de gestion et numerique)$/.test(s)) return subject;
  if (isDroitEco(subject, cls, site)) return 'Droit et économie';
  if (s === 'anglais') return isCollege(cls) ? 'LV1 Anglais' : isStmg(cls) && site !== 'TANA' ? 'Langue vivante A : anglais (dont ETLV)' : 'Langue vivante A : anglais'; // Tana : l'ETLV est faite par le professeur de spécialité
  if (s === 'mandarin' || s === 'chinois') return 'LV3 Mandarin';
  // malgache (Tana) : LV3 au collège, langue vivante C au lycée ; compte dans la moyenne générale
  if (s === 'malgache' || s === 'malagasy') return isCollege(cls) ? 'LV3 Malgache' : 'Langue vivante C : malgache';
  if (s === 'espagnol') return isCollege(cls) ? 'LV2 Espagnol' : 'Langue vivante B : espagnol';
  const map = {
    emc: 'Enseignement moral et civique', svt: 'Sciences de la vie et de la Terre', eps: 'Éducation physique et sportive',
    ses: 'Sciences économiques et sociales', snt: 'Sciences numériques et technologie',
    'specialite mathematiques': 'Spécialité mathématiques', 'specialite svt': 'Spécialité sciences de la vie et de la Terre',
    'specialite physique-chimie': 'Spécialité physique-chimie', 'specialite ses': 'Spécialité sciences économiques et sociales',
    sgn: 'Sciences de gestion et numérique',
  };
  if (map[s]) return map[s];
  // Terminale STMG : intitulé officiel de l'enseignement de spécialité et de son enseignement spécifique
  // même forme pour toutes les spécialités : « Spécialité … » (seul l'Enseignement scientifique garde « enseignement »)
  if (/^(msgn|management, sciences de gestion et numerique)$/.test(s)) return isTleStmg(cls) ? 'Spécialité management, sciences de gestion et numérique' : 'Management, sciences de gestion et numérique';
  return subject;
}

/**
 * Intitulé imprimé sur le bulletin (Terminale STMG) : même forme pour les deux sites.
 *  Tamatave : « Spécialité Droit et Économie » ; « Spécialité Management, sciences de gestion et numérique » ;
 *             « Enseignement spécifique Mercatique » ; l'ETLV est rattachée à l'anglais.
 *  Tana : matières séparées, dans cet ordre : « Spécialité Droit » ; « et Économie » (ligne suivante) ;
 *         « Spécialité Management, sciences de gestion et numérique (dont ETLV) » ; « Enseignement spécifique Mercatique » :
 *         l'ETLV y est rattachée à la spécialité (faite par son professeur), pas à l'anglais.
 * Les autres matières gardent officialLabel. Seul le bulletin est concerné : l'ENT garde ses noms courts.
 */
export function bulletinLabel(subject, cls, site = activeSite()) {
  const s = fold(subject);
  if (isTleStmg(cls)) {
    const tana = site === 'TANA';
    if (!tana && /^(economie|droit et economie|eco[\s-]*droit)$/.test(s)) return 'Spécialité Droit et Économie';
    if (tana && s === 'droit') return 'Spécialité Droit';
    if (tana && s === 'economie') return 'et Économie';
    if (/^(msgn|management|management, sciences de gestion et numerique)$/.test(s)) return `Spécialité Management, sciences de gestion et numérique${tana ? ' (dont ETLV)' : ''}`;
    if (/^(mercatique|enseignement (de|specifique) mercatique|spe(cialite)? mercatique)$/.test(s)) return 'Enseignement spécifique Mercatique';
  }
  // autres matières et classes : intitulé habituel (anglais : « dont ETLV » à Tamatave seulement)
  return officialLabel(subject, cls, site);
}

/** Parties à préciser sur chaque devoir, avec leur minimum par trimestre ; [] pour les autres matières. */
export function partsFor(service) {
  if (!service) return [];
  if (isDroitEco(service.subject, service.cls)) return [{ id: 'DROIT', label: 'Droit', min: 4 }, { id: 'ECO', label: 'Économie', min: 4 }];
  if (activeSite() !== 'TANA' && isStmg(service.cls) && fold(service.subject) === 'anglais') return [{ id: 'ETLV', label: 'ETLV', min: 1, optional: true }];
  return [];
}

/** Parties qui n'ont pas encore assez de devoirs : [{ label, have, min }]. */
export function missingParts(service, evaluations = []) {
  return partsFor(service).map((p) => ({ ...p, have: evaluations.filter((e) => e.part === p.id).length }))
    .filter((p) => p.have < p.min);
}

// Compétences de « Droit et économie » : chacune commence par « Droit : » ou « Économie : » (au moins une de chaque).
const COMP_PREFIX = { DROIT: 'Droit : ', ECO: 'Économie : ' };
export const compPart = (c) => (/^\s*droit\s*:/i.test(c) ? 'DROIT' : /^\s*[ée]conomie\s*:/i.test(c) ? 'ECO' : null);
export const compText = (c) => String(c ?? '').replace(/^\s*(droit|[ée]conomie)\s*:\s*/i, '');
export const withCompPart = (c, part) => `${part ? COMP_PREFIX[part] : ''}${compText(c)}`;
/** Parties sans compétence (Droit et économie) : [{ id, label }]. */
export function missingCompParts(service, comps = []) {
  return partsFor(service).filter((p) => !p.optional && !comps.some((c) => compPart(c) === p.id));
}

/** Nom affiché d'une matière dans l'ENT (même intitulé que le bulletin). */
export const sl = (subject, cls) => (subject ? officialLabel(subject, cls) : subject);
