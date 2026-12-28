// Frais de scolarité montrés aux familles (Tamatave), calculés d'après la caisse de cet appareil.
// Éteint par défaut (settings.familyFees) : la Direction l'allume quand tous les paiements sont saisis.
import { CASH_ACCOUNTS, duesStatus, feesFor, reductionFor, accountsKey } from './components/CollectPayment.jsx';
import { studentDues } from './rules/billing.js';
import { articleKeys } from './rules/paymentsImport.js';
import { feesFlag } from './rules/certFees.js';
import { familyStatement } from './rules/familyFees.js';
import { loadImport } from './importStore.js';
import { readStored } from './persist.js';
import { today } from './clock.js';

const fold = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const receipts = () => (readStored('ent-s-recus') ?? []).filter((r) => r.status !== 'ANNULE');
const movements = () => loadImport()?.payments?.movements ?? [];
/** Date du dernier paiement enregistré (import ou caisse), ou null. */
export const lastPayment = () => [...movements().filter((m) => m.dir !== 'OUT'), ...receipts()].map((m) => m.date).filter(Boolean).sort().at(-1) ?? null;
/** La caisse de cet appareil contient-elle des paiements ? Sinon, on ne calcule rien. */
export const hasPayments = () => Boolean(movements().length || readStored(accountsKey()));
const accountFor = (v) => CASH_ACCOUNTS.find((x) => fold(x.name) === fold(`${v.lastName} ${v.firstName}`) && x.cls === v.cls);

/** Fiche d'élève → { flag, statement } ; null si éteint (tout est retiré) ; undefined si on ne sait pas (rien n'est touché). */
export function feesForFamily(v, settings) {
  if (!settings?.familyFees) return null;
  if (!hasPayments()) return undefined;
  const a = accountFor(v); const fees = a && feesFor(a);
  if (!fees) return undefined;
  const dates = {};
  movements().filter((m) => m.student === fold(a.name)).forEach((m) => articleKeys(String(m.label ?? '').split(' — ')[0]).forEach((k) => { dates[k] ??= m.date; }));
  receipts().filter((r) => r.studentId === a.id).forEach((r) => (r.lines ?? []).forEach((l) => { dates[l.key] = r.date; }));
  const items = [...studentDues({ ...a, reduction: reductionFor(a) }, fees, settings, today()).filter((i) => !a.leftOn || i.status === 'PAYE' || i.due <= a.leftOn),
    ...(a.extras ?? []).map((x) => ({ ...x, status: a.paid.includes(x.key) ? 'PAYE' : 'ECHU' }))];
  return { flag: feesFlag(duesStatus([a], settings, today(), 'ECOLAGE')[0]), statement: familyStatement(items, dates, lastPayment()) };
}
/** Combien d'élèves auraient 2 mois de retard ou plus (contrôle avant d'allumer). */
export const lateCount = (settings) => duesStatus(CASH_ACCOUNTS, settings, today(), 'ECOLAGE').filter((s) => feesFlag(s)).length;
