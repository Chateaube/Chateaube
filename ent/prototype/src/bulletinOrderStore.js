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
/** Ordre du bulletin : celui de Tamatave, le même à Tana. */
export function savedBulletinOrder() {
  if (activeSite() === 'TANA' && tamataveOrder().length) return tamataveOrder();
  let own = [];
  try { own = JSON.parse(localStorage.getItem(KEY))?.bulletin?.subjectOrder ?? []; } catch { /* rien */ }
  return own.length || activeSite() !== 'TANA' ? own : tamataveOrder();
}
