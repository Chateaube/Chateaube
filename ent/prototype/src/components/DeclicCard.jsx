import React, { useEffect, useState } from 'react';
import { Relief } from './Cahier.jsx';

// DÉCLIC : site de révisions de l'école (1re et Terminale), ouvert avec l'identifiant et le code de l'ENT.
// La carte n'apparaît que si le site publié est relié à l'ENT (sinon il tourne en démonstration, sans vrais comptes).
export const DECLIC_URL = 'https://chateaube.github.io/declic/';
const ENT_SERVER = 'kznhazemmybzjlwbqfrc.supabase.co';
export const declicFor = (cls) => /^(1re|Terminale)\b/.test(cls ?? '');
export const isLinked = (config) => new RegExp(`^export const SUPABASE_URL = ['"]https://${ENT_SERVER.replace(/\./g, '\\.')}`, 'm').test(config ?? '');

export default function DeclicCard({ cls }) {
  const [linked, setLinked] = useState(false);
  const show = declicFor(cls);
  useEffect(() => {
    if (!show) return undefined;
    let on = true;
    fetch(`${DECLIC_URL}js/config.js`).then((r) => (r.ok ? r.text() : '')).then((t) => { if (on) setLinked(isLinked(t)); }).catch(() => { /* hors ligne : pas de carte */ });
    return () => { on = false; };
  }, [show]);
  if (!show || !linked) return null;
  return (
    <a href={DECLIC_URL} target="_blank" rel="noopener noreferrer" className="pt-l rounded-2xl bg-white p-4 shadow-soft">
      <span className="vi" style={{ '--cb': '#8FA3E3' }}><Relief name="cible" /></span>
      <span><span className="block font-semibold text-navy-900">Réviser avec DÉCLIC</span><span className="text-sm text-slate-700">Cours, fiches et quiz. Connecte-toi avec ton identifiant et ton code de l'ENT.</span></span><span aria-hidden="true">↗</span>
    </a>
  );
}
