// Ordre des matières du bulletin choisi par la Direction (Paramètres du bulletin), lu sur l'appareil de la Direction.
import { readTamatave } from './site.js';
const KEY = 'ent-chateaubriand-settings-v3';
/**
 * Ordre des matières : celui de l'école (rules/subjectOrder.js), identique à Tamatave et à Tana.
 * Les anciens ordres enregistrés sur les appareils ne sont plus lus : ils plaçaient l'EPS avant les spécialités.
 */
export const tamataveOrder = () => [];
export function tamataveMargin() {
  try { return JSON.parse(readTamatave(KEY))?.bulletin?.marginMm ?? null; } catch { return null; }
}
export const savedBulletinOrder = () => [];
