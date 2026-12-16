// Trimestre de tout l'ENT (en haut de l'écran, personnel) : par défaut le trimestre en cours ; un trimestre passé
// reste consultable, le suivant peut être préparé. Les écrans ouverts se rechargent sur le trimestre choisi.
import React from 'react';
import { TERMS } from '../rules/terms.js';
import { TERM, setTermId, defaultTerm } from '../termState.js';

export default function TermSwitch() {
  const now = defaultTerm().id;
  return (
    <select value={TERM.id} onChange={(e) => setTermId(e.target.value)} aria-label="Trimestre affiché dans l'ENT" title="Trimestre affiché dans tout l'ENT"
      className={`!w-auto shrink-0 rounded-full border-0 px-3 py-1 text-xs font-semibold ${TERM.id === now ? 'bg-white/15 text-white' : 'bg-amber-300 text-amber-950'}`}>
      {TERMS.map((t) => <option key={t.id} value={t.id} className="text-slate-900">{t.label}{t.id === now ? ' (en cours)' : ''}</option>)}
    </select>
  );
}
