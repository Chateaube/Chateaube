import React, { useEffect, useRef, useState } from 'react';
import { dessinOuverture, DUREE_OUVERTURE } from '../ouverture.js';

// Ouverture de l'ENT : l'animation du logo, juste après une connexion réussie (jamais au simple retour sur la page).
// Elle couvre le chargement des données ; un appui, Échap ou « Passer » l'arrête. Sans mouvement si l'appareil le demande.
const CLE = 'ent-ouverture';
// le nom tient dans le panneau de verre, sur ordinateur comme sur téléphone
const echelle = () => Math.min(window.innerWidth / (window.innerWidth < 700 ? 1760 : 1860), window.innerHeight / 960);
const calme = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
export const lancerOuverture = () => { if (calme()) return; try { sessionStorage.setItem(CLE, String(Date.now())); } catch { /* stockage indisponible : pas d'animation */ } };
export const finOuverture = () => { try { sessionStorage.removeItem(CLE); } catch { /* rien */ } };
/** Secondes écoulées depuis la connexion (null : rien à jouer). L'application peut recharger une fois pendant l'ouverture. */
export const ouvertureEnCours = () => { try { const t = Number(sessionStorage.getItem(CLE)); const s = (Date.now() - t) / 1000; return t && s >= 0 && s < DUREE_OUVERTURE ? s : null; } catch { return null; } };

export default function Ouverture({ onEnd, pret, efface = false }) {
  const root = useRef(null);
  const [fini, setFini] = useState(false);
  const fin = useRef(onEnd); fin.current = onEnd;
  const dernier = useRef(null);
  const passer = () => { finOuverture(); dernier.current?.(); setFini(true); };
  useEffect(() => {
    let raf = 0; const el = root.current; const scene = el.querySelector('.ouv-s');
    const taille = () => { scene.style.transform = `translate(-50%, -50%) scale(${echelle()})`; };
    taille(); window.addEventListener('resize', taille);
    const touche = (e) => { if (e.key === 'Escape') passer(); };
    document.addEventListener('keydown', touche);
    let rendu;
    try { rendu = dessinOuverture(el, Number(el.dataset.q), Math.max(1, 14 / (32 * echelle()))); } catch { passer(); }
    const t0 = performance.now() - (ouvertureEnCours() ?? 0) * 1000;
    const pas = (n) => { const t = Math.max(0, (n - t0) / 1000); rendu(Math.min(t, DUREE_OUVERTURE)); if (t < DUREE_OUVERTURE) raf = requestAnimationFrame(pas); else passer(); };
    dernier.current = () => { cancelAnimationFrame(raf); rendu?.(DUREE_OUVERTURE); };
    if (rendu) raf = requestAnimationFrame(pas);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', taille); document.removeEventListener('keydown', touche); };
  }, []);
  // l'écran s'ouvre une fois l'animation finie (ou passée) et les données reçues ; d'ici là, le nom reste affiché
  useEffect(() => { if (fini && pret) fin.current(); }, [fini, pret]);
  const q = Math.min(1, Math.max(0.35, echelle() * Math.min(window.devicePixelRatio || 1, 2)));
  const toile = { width: Math.round(1920 * q), height: Math.round(1080 * q) };
  return (
    <div ref={root} className={`ouv${efface ? ' fin' : ''}`} data-q={q} onClick={passer}>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><filter id="goo" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB"><feGaussianBlur data-o="fb" stdDeviation="5" /><feColorMatrix data-o="fm" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 12 -5.5" /></filter></svg>
      <div className="ouv-v" />
      <div className="ouv-s" role="img" aria-label="Lycée Chateaubriand, 1994"><canvas data-o="papier" {...toile} /><canvas data-o="encre" {...toile} /><canvas data-o="eclat" {...toile} /></div>
      {fini ? (!efface && <p className="ouv-p">Ouverture de votre espace…</p>) : <button type="button" className="ouv-p" onClick={passer}>Passer</button>}
      <p className="sr-only" role="status">Connexion réussie, ouverture de l'ENT.</p>
    </div>
  );
}
