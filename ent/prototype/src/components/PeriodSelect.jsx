// Choix de la période d'une liste : toute l'année, un trimestre ou un mois.
import { periodOptions } from '../rules/terms.js';

const OPTIONS = periodOptions();

export default function PeriodSelect({ value, onChange, className = '' }) {
  return (
    <label className={`flex items-center gap-1 text-xs text-slate-600 ${className}`}>Période
      <select value={value} onChange={(e) => onChange(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-sm">
        <option value="ALL">Toute l'année</option>
        <optgroup label="Trimestre">{OPTIONS.filter(([k]) => /^T\d$/.test(k)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</optgroup>
        <optgroup label="Mois">{OPTIONS.filter(([k]) => k.startsWith('M')).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</optgroup>
      </select>
    </label>
  );
}
