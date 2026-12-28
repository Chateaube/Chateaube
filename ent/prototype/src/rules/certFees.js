// Certificat de scolarité et frais de scolarité : 1 mois de retard, on signe ; 2 mois ou plus, la Direction refuse
// (motif proposé, qu'elle valide elle-même). Aucun refus automatique.
export const CERT_REFUSE_FROM = 2;

/** Mois de frais de scolarité en retard pour un élève : { months: ['octobre', …], amount } ou null si compte introuvable. */
export function lateTuition(status) {
  if (!status) return null;
  const late = status.late ?? [];
  return { months: late.map((i) => String(i.short ?? i.label ?? '').toLowerCase()), amount: status.overdue ?? 0 };
}

/** « à refuser » dès 2 mois en retard. */
export const mustRefuse = (late) => (late?.months?.length ?? 0) >= CERT_REFUSE_FROM;

export const refusalText = (late) =>
  `Frais de scolarité non réglés (${late.months.join(', ')}). Le certificat sera délivré après régularisation auprès du secrétariat.`;

/** Fiche de l'élève (lue par l'élève et ses parents) : { since, months } dès 2 mois de retard, sinon null. */
export function feesFlag(status) {
  const late = lateTuition(status);
  if (!mustRefuse(late)) return null;
  const since = (status.late ?? []).map((i) => i.due).filter(Boolean).sort()[0] ?? status.firstDue ?? null;
  return { since, months: late.months.length };
}
export const sinceText = (iso) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
