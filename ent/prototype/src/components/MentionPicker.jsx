// Mention du conseil à cocher (une seule). La suggestion vient de la moyenne générale (félicitations dès 16,
// compliments dès 14, encouragements dès 12) et des avis des professeurs (avertissements). Seule une mention
// cochée figure sur le bulletin.
import { COUNCIL_DECISIONS, fmtAvg } from '../rules/grading.js';

export default function MentionPicker({ value, proposal, average, onPick }) {
  const suggested = COUNCIL_DECISIONS.find((d) => d.id && d.id === proposal);
  return (
    <fieldset className="mt-3">
      <legend className="text-xs font-medium text-slate-600">Mention du conseil (imprimée sur le bulletin)
        <span className="ml-1 font-normal text-navy-700">· {suggested ? `suggestion : ${suggested.label}` : 'aucune suggestion'} (moyenne {fmtAvg(average)})</span></legend>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {[...COUNCIL_DECISIONS.filter((d) => d.id), { id: '', label: 'Aucune' }].map((d) => {
          const on = value === d.id;
          const hint = !on && d.id && d.id === proposal;
          return (
            <button key={d.id || 'aucune'} type="button" role="checkbox" aria-checked={on} onClick={() => onPick(on ? undefined : d.id)}
              className={`rounded-full px-3 py-1 text-sm font-medium ring-1 ${on ? (d.tone === 'red' ? 'bg-red-700 text-white ring-red-700' : 'bg-navy-700 text-white ring-navy-700') : hint ? 'bg-navy-50 text-navy-900 ring-2 ring-navy-400' : 'bg-white text-slate-700 ring-slate-300'}`}>
              {on ? '☑' : '☐'} {d.label}{hint ? ' · suggérée' : ''}
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-[11px] text-slate-500">Barème : félicitations dès 16, compliments dès 14, encouragements dès 12 ; avertissement si 2 matières au moins le signalent.{value === undefined ? ' Rien de coché : pas de mention sur le bulletin.' : ''}</p>
    </fieldset>
  );
}
