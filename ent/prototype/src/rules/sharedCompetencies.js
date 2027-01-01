import { levelOf } from '../data/grades.js';

const fold = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const year = (cls) => levelOf(cls).split(' ')[0];

/**
 * Classes qui peuvent avoir les mêmes compétences que celle-ci : seulement en anglais, en espagnol, en EMC et en EPS, entre Générale et
 * STMG de la même année (1re ou Terminale). Toute autre matière a son programme par série : rien n'est proposé.
 */
export const sharedClasses = (service, services = []) => (/anglais|espagnol|\bemc\b|moral et civique|\beps\b|education physique/.test(fold(service?.subject)) && /^(1re|Tle)$/.test(year(service.cls))
  ? services.filter((x) => x.id !== service.id && x.subject === service.subject && year(x.cls) === year(service.cls)) : []);
