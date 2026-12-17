// Facture pro forma (Direction et secrétariat) : ce que coûte la scolarité d'un élève sur une période (année,
// trimestre ou mois), pour une demande de prise en charge (entreprise, sponsor). Ce n'est ni un reçu ni un
// acquit : rien n'est encaissé ni dû en plus. Les lignes viennent des échéances de l'élève (Classes & tarifs).
import { termOfDate, TERMS } from './terms.js';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Date qui situe une échéance dans l'année : le 15 du mois pour la scolarité mensuelle, sinon sa date d'échéance. */
const dateOf = (it) => (it.month ? `${String(it.label).match(/(\d{4})$/)?.[1] ?? ''}-${String(it.month).padStart(2, '0')}-15` : String(it.due ?? '').slice(0, 10));

/** Périodes proposées : l'année, les trimestres, les mois de l'année scolaire (septembre à juin). */
export function proformaPeriods(startYear) {
  const months = [9, 10, 11, 12, 1, 2, 3, 4, 5, 6].map((m) => {
    const y = m >= 9 ? startYear : startYear + 1;
    return [`M${y}-${String(m).padStart(2, '0')}`, `${MONTHS[m - 1]} ${y}`];
  });
  return [['ANNEE', `Année scolaire ${startYear}-${startYear + 1}`], ...TERMS.map((t) => [t.id, t.label]), ...months];
}

/** L'échéance entre-t-elle dans la période ? */
export function inProformaPeriod(it, period) {
  if (!period || period === 'ANNEE') return true;
  const d = dateOf(it);
  if (!d) return false;
  if (period.startsWith('M')) return d.slice(0, 7) === period.slice(1);
  return termOfDate(d) === period;
}

/** Libellé d'une ligne : le mois seul pour la scolarité (« Frais de scolarité — janvier 2027 »). */
export const proformaLabel = (it) => (it.month ? `Frais de scolarité — ${it.short ?? it.label}` : it.label);

/**
 * Lignes de la facture : échéances de l'élève dans la période (réduction déjà appliquée), plus les lignes libres
 * (natation, tee-shirt…) { label, unit, qty }. Renvoie { lines: [{ label, unit, qty, total }], total }.
 */
export function proformaLines(items = [], period = 'ANNEE', extra = []) {
  const lines = [
    ...items.filter((it) => it.status !== 'EXONERE' && it.amount > 0 && inProformaPeriod(it, period))
      .map((it) => ({ key: it.key, label: proformaLabel(it), unit: it.amount, qty: 1, total: it.amount, paid: it.status === 'PAYE', ...(it.month ? { month: it.month, short: it.short ?? it.label } : {}) })),
    ...extra.filter((x) => String(x.label ?? '').trim() && Number(x.unit) > 0 && Number(x.qty) > 0)
      .map((x, i) => ({ key: `extra-${i}`, label: String(x.label).trim(), unit: Number(x.unit), qty: Number(x.qty), total: Number(x.unit) * Number(x.qty) })),
  ];
  return { lines, total: lines.reduce((s, l) => s + l.total, 0) };
}

/** Numéro suivant : PF-<site>-<année>-<n° sur 3 chiffres>, sans trou ni doublon dans la liste des factures émises. */
export function nextProformaNumber(issued = [], site = 'TMV', year = 2026) {
  const prefix = `PF-${site}-${String(year).slice(2)}-`;
  const n = issued.map((x) => String(x.number ?? '')).filter((x) => x.startsWith(prefix)).map((x) => Number(x.slice(prefix.length)) || 0);
  return `${prefix}${String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0')}`;
}

/**
 * Regroupe les mois de scolarité sur une seule ligne, à la place du premier mois :
 * « Frais de scolarité (Janvier / Février / Mars 2027) ». Même montant chaque mois : montant mensuel × nombre de mois.
 */
export function groupTuition(lines = []) {
  const months = lines.filter((l) => l.month);
  if (months.length < 2) return lines;
  const parts = months.map((l) => String(l.short ?? '').split(' '));
  const sameYear = parts.every((x) => x.at(-1) === parts[0].at(-1));
  const text = sameYear ? `${parts.map((x) => x.slice(0, -1).join(' ')).join(' / ')} ${parts[0].at(-1)}` : months.map((l) => l.short).join(' / ');
  const total = months.reduce((s, l) => s + l.total, 0);
  const same = months.every((l) => l.unit === months[0].unit);
  const one = { key: 'ECO-GROUPE', label: `Frais de scolarité (${text})`, unit: same ? months[0].unit : total, qty: same ? months.length : 1, total };
  const first = lines.indexOf(months[0]);
  return lines.flatMap((l, i) => (i === first ? [one] : l.month ? [] : [l]));
}

/** Intitulé sous « Fait le … » : celui de la personne qui imprime (Direction, Économe ou Secrétariat). */
export const signerTitle = (role, econome = false) => (role === 'DIRECTION' ? 'La Direction' : econome ? 'L\'Économe' : 'Le Secrétariat');
