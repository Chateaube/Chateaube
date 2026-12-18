// Ordre des matières du bulletin choisi par la Direction (Paramètres du bulletin), lu sur l'appareil de la Direction.
import { activeSite, readTamatave } from './site.js';
const KEY = 'ent-chateaubriand-settings-v3';
/** Tana sans ordre à elle : celui de Tamatave. */
export function tamataveOrder() {
  try { return JSON.parse(readTamatave(KEY))?.bulletin?.subjectOrder ?? []; } catch { return []; }
}
export function tamataveMargin() {
  try { return JSON.parse(readTamatave(KEY))?.bulletin?.marginMm ?? null; } catch { return null; }
}
/** Ordre du bulletin : priorité aux réglages locaux de Tana, repli sur Tamatave si vide. */
export function savedBulletinOrder() {
  let own = [];
  try {
    own = JSON.parse(localStorage.getItem(KEY))?.bulletin?.subjectOrder ?? [];
  } catch {
    /* rien */
  }
  if (own.length) return own;
  if (activeSite() === 'TANA') return tamataveOrder();
  return [];
}
