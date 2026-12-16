// Mention du conseil. La suggestion (voir councilSuggestion : chaque matière, avis des professeurs, progrès)
// n'est JAMAIS appliquée d'elle-même : elle est écrite à côté, la Direction l'ajoute ou la refuse.
// Seule une mention choisie figure sur le bulletin.
import { COUNCIL_DECISIONS, fmtAvg } from '../rules/grading.js';

const LABEL = Object.fromEntries(COUNCIL_DECISIONS.map((d) => [d.id, d.label]));
const isWarning = (id) => /^AVERT/.test(id ?? '');

/** Ligne « Suggestion : Compliments (raison) [Ajouter] [Refuser] » ; rien si la mention est déjà choisie. */
function SuggestionLine({ suggestion, onPick, compact = false }) {
  if (!suggestion) return null;
  const has = Boolean(suggestion.id);
  return (
    <span className={`flex flex-wrap items-center gap-1.5 ${compact ? 'text-[11px]' : 'text-xs'}`}>
      <span className="text-slate-600">Suggestion : <strong className={isWarning(suggestion.id) ? 'text-red-800' : 'text-navy-800'}>{has ? LABEL[suggestion.id] : 'aucune mention'}</strong>
        {suggestion.why && <span className="text-slate-500"> ({suggestion.why})</span>}</span>
      {has && <button type="button" onClick={() => onPick(suggestion.id)} className="rounded-full bg-emerald-700 px-2.5 py-0.5 font-semibold text-white">Ajouter</button>}
      <button type="button" onClick={() => onPick('')} className="rounded-full px-2.5 py-0.5 font-semibold text-slate-700 ring-1 ring-slate-300">{has ? 'Refuser' : 'OK, aucune'}</button>
    </span>
  );
}

/** Case de la grille : la mention choisie, ou la suggestion à ajouter / refuser. */
export function MentionCell({ decided, suggestion, onPick, canEdit }) {
  if (decided !== undefined) return <span className={decided ? `font-semibold ${isWarning(decided) ? 'text-red-800' : 'text-slate-900'}` : 'text-slate-500'}>{decided ? LABEL[decided] : 'Aucune'}</span>;
  if (!canEdit) return <span className="text-slate-500">{suggestion?.id ? `suggestion : ${LABEL[suggestion.id]}` : '—'}</span>;
  return <SuggestionLine suggestion={suggestion} onPick={onPick} compact />;
}

export default function MentionPicker({ value, suggestion, average, onPick }) {
  return (
    <fieldset className="mt-3">
      <legend className="text-xs font-medium text-slate-600">Mention du conseil (imprimée sur le bulletin) · moyenne {fmtAvg(average)}</legend>
      {value === undefined && <div className="mt-1.5 rounded-md bg-navy-50/60 px-2 py-1.5"><SuggestionLine suggestion={suggestion} onPick={onPick} /></div>}
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {[...COUNCIL_DECISIONS.filter((d) => d.id), { id: '', label: 'Aucune' }].map((d) => {
          const on = value === d.id;
          return (
            <button key={d.id || 'aucune'} type="button" role="checkbox" aria-checked={on} onClick={() => onPick(on ? undefined : d.id)}
              className={`rounded-full px-3 py-1 text-sm font-medium ring-1 ${on ? (d.tone === 'red' ? 'bg-red-700 text-white ring-red-700' : 'bg-navy-700 text-white ring-navy-700') : 'bg-white text-slate-700 ring-slate-300'}`}>
              {on ? '☑' : '☐'} {d.label}
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-[11px] text-slate-500">Félicitations : moyenne ≥ 16, aucune matière sous 12, attitude sérieuse. Compliments : moyenne ≥ 14, aucune matière sous 10, travail régulier. Encouragements : efforts signalés ou progrès d'au moins 1 point. Avertissement : signalé dans 2 matières au moins.</p>
    </fieldset>
  );
}
