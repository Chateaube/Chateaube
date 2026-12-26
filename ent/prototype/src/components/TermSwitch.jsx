// Trimestre de tout l'ENT (en haut de l'écran, personnel) : par défaut le trimestre en cours ; un trimestre passé
// reste consultable, le suivant peut être préparé. Les écrans ouverts se rechargent sur le trimestre choisi.
import React, { useEffect, useState } from 'react';
import { TERMS } from '../rules/terms.js';
import { TERM, setTermId, defaultTerm } from '../termState.js';

export default function TermSwitch() {
  const now = defaultTerm().id;
  // téléphone : « T2 » (la barre du haut doit tenir dans l'écran) ; la couleur dit déjà si ce n'est pas le trimestre en cours
  const narrow = () => typeof window !== 'undefined' && window.innerWidth < 640;
  const [small, setSmall] = useState(narrow);
  useEffect(() => { const on = () => setSmall(narrow()); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  return (
    <select value={TERM.id} onChange={(e) => setTermId(e.target.value)} aria-label="Trimestre affiché dans l'ENT" title="Trimestre affiché dans tout l'ENT"
      className={`!w-auto shrink-0 rounded-full border-0 px-2.5 py-1 sm:px-3 text-xs font-semibold ${TERM.id === now ? 'bg-white/15 text-white' : 'bg-amber-300 text-amber-950'}`}>
      {TERMS.map((t) => <option key={t.id} value={t.id} className="text-slate-900">{small ? `T${TERMS.indexOf(t) + 1}` : `${t.label}${t.id === now ? ' (en cours)' : ''}`}</option>)}
    </select>
  );
}
