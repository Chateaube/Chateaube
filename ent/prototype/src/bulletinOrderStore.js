// Ordre des matières du bulletin choisi par la Direction (Paramètres du bulletin), lu sur l'appareil de la Direction.
export function savedBulletinOrder() {
  try { return JSON.parse(localStorage.getItem('ent-chateaubriand-settings-v3'))?.bulletin?.subjectOrder ?? []; } catch { return []; }
}
