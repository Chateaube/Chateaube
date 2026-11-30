import { logActivity } from '../activityStore.js';
import { siblingsOf } from '../siblingsStore.js';
import React, { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, Icon } from './ui.jsx';
import { JOURNALS, CLASS_FEES, STUDENT_ACCOUNTS, BANKS, FAMILIES, REDUCTION_TYPES } from '../data/accounting.js';
import { studentDues, defaultSelection, validateInstrument, buildReceipts, PAYMENT_METHODS, lastReceiptNumbers, RECEIPT_PREFIX, isNewStudent } from '../rules/billing.js';
import { supabase, ONLINE } from '../online/client.js';
import { activeSite, SITE_CODES } from '../site.js';
import { formatAr } from '../rules/finance.js';
import ReceiptTicket from './ReceiptTicket.jsx';
import { downloadOfficialReceipt } from '../officialReceiptPdf.js';
import { printOnly } from '../print.js';
import { loadImport } from '../importStore.js';
import { seniority, withEntry } from '../rules/documents.js';
import { CLASSES } from '../data/schoollife.js';
import { DEMO_SPECIALTIES } from '../data/manuals.js';
import { kitFor, kitTotals } from '../rules/manuals.js';
import { loadManuals, manualsDefined } from '../manualsStore.js';
import { realData, demoOr } from '../demoData.js';
import { useOnline } from '../online.js';
import { liveArray } from '../demoData.js';
import { usePersistent, readStored } from '../persist.js';
import { today } from '../clock.js';
import { studentLabel as sn } from '../studentNames.js';

/**
 * Tarifs d'un élève : grille de sa classe + lot de manuels (location des titres à rendre,
 * cahiers gardés), selon ses spécialités. Les prix des manuels se fixent dans « Manuels scolaires ».
 */
export function feesFor(account, manuals = loadManuals().manuals) {
  const row = CLASS_FEES.find((f) => f.cls === account.cls);
  if (!row) return null;
  // vraies données sans liste de manuels saisie : ni location ni cahiers (les prix d'exemple ne sont pas facturés)
  if (realData() && !manualsDefined()) return { ...row, location: 0, cahiers: 0, manualsUnknown: true };
  const items = kitFor(account.cls, account.specialties ?? [], manuals);
  if (!items.length) return row;
  const t = kitTotals(items);
  return {
    ...row, location: t.rental, cahiers: t.sold,
    locationLabel: `Location des manuels (${t.rentalCount} × ${new Intl.NumberFormat('fr-FR').format(t.rentalCount ? t.rental / t.rentalCount : 0).replace(/ | /g, ' ')})`,
    cahiersLabel: `Cahiers d'activités (${t.soldCount})`,
  };
}

// Comptes de la caisse : comptes détaillés de la démo + les autres élèves des classes
// (réinscription, fascicule, location et septembre déjà réglés)
// Élèves importés : un compte par élève ; les frais déjà payés viennent de l'onglet « 7 Paiements »
const importedAccounts = () => {
  const imp = loadImport();
  // fiches modifiées dans l'ENT, plus les élèves de l'import qui n'en ont pas encore (ajoutés depuis)
  const known = new Set((imp?.profiles ?? []).map((p) => p.id));
  const list = imp?.profiles ? [...imp.profiles, ...(imp.students ?? []).filter((s) => !known.has(s.id))] : imp?.students;
  if (!list?.length) return null;
  const keyOf = (s) => `${s.lastName} ${s.firstName}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  // arrivée en cours d'année sans date d'entrée dans la fiche : la date du paiement de l'inscription fait foi
  // (ex. inscrit le 16 novembre → scolarité due à partir de novembre, pas depuis septembre)
  const arrival = (s) => (imp.payments?.movements ?? [])
    .filter((m) => (m.student === keyOf(s) || (m.mat && m.mat === String(s.number ?? s.id ?? '').trim().toUpperCase())) && /^Inscription\b/i.test(m.label ?? ''))
    .map((m) => m.date).sort()[0] ?? null;
  const enrolledOn = (s) => {
    if (s.enteredOn) return seniority(s.enteredOn)?.isNew && s.enteredOn > '2026-09-01' ? s.enteredOn : '2026-09-01';
    const a = arrival(s);
    return a && a > '2026-09-01' ? a : '2026-09-01';
  };
  return list.map(withEntry).filter((s) => CLASS_FEES.some((f) => f.cls === s.cls)).map((s) => ({
    // nouvel élève : frais d'inscription et compte ouvert au mois d'arrivée ; ancien : réinscription
    id: s.id, name: `${s.lastName} ${s.firstName}`, cls: s.cls, family: '', // fratrie : liens posés dans la fiche (familyText), jamais d'après le nom
    isNew: seniority(s.enteredOn)?.isNew ?? false, specialties: s.specialties ?? [], enrolledOn: enrolledOn(s),
    // frais déjà réglés : onglet « 7 Paiements » du modèle
    // par nom (import d'origine) et par matricule (le nom a pu être corrigé depuis dans l'ENT)
    paid: [...new Set([...(imp.payments?.paid?.[`${s.lastName} ${s.firstName}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()] ?? []),
      ...(imp.payments?.paid?.[`#${String(s.number ?? s.id ?? '').trim().toUpperCase()}`] ?? [])])],
  }));
};
const demoAccounts = () => [
  ...STUDENT_ACCOUNTS,
  ...Object.entries(CLASSES).flatMap(([cls, names]) => names
    .filter((n) => !STUDENT_ACCOUNTS.some((a) => a.name === n))
    .map((n, i) => ({
      id: `g-${cls}-${i}`, name: n, cls, family: `Famille ${n.split(' ')[0]}`, isNew: false, enrolledOn: '2026-09-01', specialties: DEMO_SPECIALTIES[n] ?? [],
      paid: ['REINSCRIPTION', 'FASCICULE', 'LOCATION', 'CAHIERS', 'ECO-09', ...(i % 2 ? ['ECO-10'] : [])],
    }))),
];
// Relu quand l'import change (l'import peut se faire sans recharger la page)
let accountsCache = { key: undefined, value: [] };
const currentAccounts = () => {
  const imp = loadImport();
  const key = imp?.students?.length ? `${imp.importedAt}|${imp.students.length}|${imp.payments?.movements?.length ?? 0}` : null;
  if (key !== accountsCache.key) accountsCache = { key, value: importedAccounts() ?? demoAccounts() };
  return accountsCache.value;
};
/**
 * Comptes enregistrés complétés par l'import actuel : un élève ajouté par un nouvel import a son compte ; un élève
 * déjà là garde tout ce qui a été fait depuis (encaissements, réduction, droits d'examen…) et reçoit les paiements
 * repris (onglet 7) ; nom, classe et spécialités suivent la fiche. Un élève parti garde son compte.
 */
export function mergeAccounts(stored, fresh) {
  if (!stored?.length) return fresh ?? [];
  if (!fresh?.length) return stored;
  const byId = new Map(stored.map((a) => [a.id, a]));
  const out = fresh.map((f) => { const s0 = byId.get(f.id); return s0 ? { ...f, ...s0, name: f.name, cls: f.cls, specialties: f.specialties, enrolledOn: [f.enrolledOn, s0.enrolledOn].filter(Boolean).sort().at(-1), paid: [...new Set([...(s0.paid ?? []), ...(f.paid ?? [])])] } : f; });
  stored.forEach((s0) => { if (!fresh.some((f) => f.id === s0.id)) out.push(s0); });
  return out;
}
// comptes enregistrés (encaissements faits depuis), complétés par l'import ; sinon comptes de départ
/**
 * Fiches marquées dans le dossier de l'élève : doublon (duplicateOf : ses paiements passent sur la bonne fiche, le
 * compte en double disparaît) ; départ (leftOn : plus rien n'est dû après la date de départ, historique gardé).
 */
export function applyStudentStatus(accounts, profiles) {
  const dup = Object.fromEntries((profiles ?? []).filter((p) => p.duplicateOf).map((p) => [p.id, p.duplicateOf]));
  const left = Object.fromEntries((profiles ?? []).filter((p) => p.leftOn).map((p) => [p.id, p.leftOn]));
  const gone = new Set((profiles ?? []).filter((p) => p.deleted).map((p) => p.id)); // fiche supprimée (sans paiement)
  if (!Object.keys(dup).length && !Object.keys(left).length && !gone.size) return accounts;
  return accounts.filter((a) => !dup[a.id] && !(gone.has(a.id) && !(a.paid ?? []).length)).map((a) => {
    const merged = accounts.filter((d) => dup[d.id] === a.id);
    return { ...a, ...(merged.length ? { paid: [...new Set([...(a.paid ?? []), ...merged.flatMap((d) => d.paid ?? [])])] } : {}), ...(left[a.id] ? { leftOn: left[a.id] } : {}) };
  });
}
export const CASH_ACCOUNTS = liveArray(() => { const st = readStored(accountsKey()); return applyStudentStatus(st ? mergeAccounts(st, importedAccounts()) : currentAccounts(), loadImport()?.profiles); });
/** Clé d'enregistrement des comptes (paiements encaissés) : une par import, pour repartir des paiements repris. */
export const accountsKey = () => `ent-s-comptes-${loadImport()?.importedAt ?? 'demo'}`;

/**
 * Situation de chaque compte à une date : dû à date, réglé, en retard (premier mois en retard).
 * journal : 'ECOLAGE' pour les frais de scolarité seuls ; rien pour tous les frais. Réductions non comptées.
 */
/** Réduction accordée par la Direction (Caisse › Réductions) : { label, rates } ou null. */
export function reductionFor(a, types = REDUCTION_TYPES) {
  const t = a?.reduction && (types ?? []).find((x) => x.id === a.reduction.typeId);
  return t && (t.rates.ECOLAGE || t.rates.INSCRIPTION) ? { label: t.label, rates: t.rates } : null;
}
export function duesStatus(accounts, settings, today, journal) {
  const sum = (l) => l.reduce((s, i) => s + i.amount, 0);
  return accounts.map((a) => {
    const fees = feesFor(a);
    if (!fees) return null;
    // réductions et exonérations comprises (avant : oubliées ici, l'exonéré paraissait en retard)
    // élève parti : seul ce qui était dû avant son départ reste à régler
    const until = a.leftOn && a.leftOn < today ? a.leftOn : today;
    const items = studentDues({ ...a, reduction: reductionFor(a) }, fees, settings, today).filter((i) => (!journal || i.journal === journal) && i.due <= until && i.status !== 'EXONERE');
    const late = items.filter((i) => i.status === 'ECHU');
    return { account: a, plan: fees.plan, due: sum(items), paid: sum(items.filter((i) => i.status === 'PAYE')), overdue: sum(late), firstDue: late.map((i) => i.due).sort()[0] ?? null, lateItems: late.map((i) => i.short ?? i.label), late: late.map(({ key, label, short, amount, due, month }) => ({ key, label, short, amount, due, month })) };
  }).filter(Boolean);
}
const cashClasses = () => CLASS_FEES.map((f) => f.cls).filter((c) => CASH_ACCOUNTS.some((a) => a.cls === c));

/** « −25 % scolarité, −50 % inscription » */
export const reductionText = (rates) => [rates.ECOLAGE && (rates.ECOLAGE === 100 ? 'frais de scolarité offerts' : `−${rates.ECOLAGE} % frais de scolarité`), rates.INSCRIPTION && `−${rates.INSCRIPTION} % inscription`].filter(Boolean).join(', ') + ' ; autres frais à 100 %';

// Qui apporte le paiement au secrétariat (imprimé sur le ticket)
export const BEARERS = [
  { id: 'PARENT', label: 'Parent' },
  { id: 'TUTEUR', label: 'Tuteur / tutrice' },
  { id: 'ELEVE', label: 'L\'élève' },
  { id: 'AUTRE', label: 'Autre personne (employé.e de maison, chauffeur…)' },
];

// « Fratrie : Lova (3e), Fy (6e) » : frères et sœurs liés dans la fiche de l'élève (pas d'après le nom de famille)
export const familyText = (a) => {
  const sib = siblingsOf(a.id).map((id) => CASH_ACCOUNTS.find((x) => x.id === id)).filter(Boolean);
  return sib.length ? `Fratrie : ${sib.map((x) => `${x.name} (${x.cls})`).join(', ')}` : '';
};
const payerOf = (student) => FAMILIES.find((f) => f.name === student.family)?.payer;

// Impression des seuls tickets, sur rouleau de 80 mm
const printTickets = () => printOnly('.ticket-print', 'size: 80mm 200mm; margin: 2mm;');

const TODAY = today();
const fmtDate = (iso) => iso.split('-').reverse().join('/');
const inputCls = 'rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm';
const STATUS_UI = {
  PAYE: { cls: 'border-emerald-200 bg-emerald-50 text-emerald-800', label: 'Payé' },
  ECHU: { cls: 'border-red-200 bg-white text-slate-800', label: 'Échu' },
  A_ECHOIR: { cls: 'border-slate-200 bg-white text-slate-700', label: 'À échoir' },
  EXONERE: { cls: 'border-sage-100 bg-sage-50 text-sage-700', label: 'Exonéré' },
};

function DueTile({ item, checked, onToggle }) {
  const ui = STATUS_UI[item.status];
  const paid = item.status === 'PAYE' || item.status === 'EXONERE';
  return (
    <label className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm transition
      ${paid ? `${ui.cls} cursor-default` : checked ? 'border-navy-500 bg-navy-50 ring-1 ring-navy-500' : ui.cls}`}>
      <input type="checkbox" className="mt-0.5" checked={paid || checked} disabled={paid} onChange={onToggle} />
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{item.short ?? item.label}</span>
        <span className="block text-xs text-slate-500">{item.discount ? <><s className="text-slate-400">{formatAr(item.base)}</s> </> : ''}{formatAr(item.amount)} · {item.status === 'EXONERE' ? 'exonéré' : paid ? 'payé' : `${ui.label.toLowerCase()} le ${fmtDate(item.due)}`}</span>
      </span>
      {item.status === 'ECHU' && !checked && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-red-500" title="Échu, non sélectionné" />}
    </label>
  );
}

function CollectPaymentInner({ settings, articles = [], accounts: sharedAccounts, setAccounts: setSharedAccounts, reductionTypes = [], issued = [], onCollected, cashier = 'Mme Hanta (bureau)', closed = false, canCatchUp = false }) {
  const [localAccounts, setLocalAccounts] = usePersistent(accountsKey(), () => [...CASH_ACCOUNTS]);
  const accounts = sharedAccounts ?? localAccounts;
  const online = useOnline();
  const setAccounts = setSharedAccounts ?? setLocalAccounts;
  const [cls, setCls] = useState('');
  const [bearer, setBearer] = useState({ role: 'PARENT', name: '' });
  const [query, setQuery] = useState('');
  const [studentId, setStudentId] = useState(CASH_ACCOUNTS.find((a) => a.id === 'e2')?.id ?? CASH_ACCOUNTS[0]?.id);
  const [selected, setSelected] = useState(null); // null = proposition par défaut
  const [instrument, setInstrument] = useState({ method: 'ESPECES', ref: '', bank: '' });
  const [receipts, setReceipts] = useState(null);
  const [receiptsAt, setReceiptsAt] = useState('');
  const [receiptsBearer, setReceiptsBearer] = useState('');
  // Reprise : paiement déjà reçu sur un reçu papier (jours sans logiciel) — daté du jour réel, hors caisse du jour
  const [catchUp, setCatchUp] = useState({ on: false, date: '', paper: '' });
  // numéros : suite du journal des reçus (jamais un compteur qui repartirait à l'ouverture de l'écran)
  const counter = lastReceiptNumbers(issued, demoOr({ ECOLAGE: 412, FRAIS_ANNEXES: 208, DROITS_EXAMEN: 57 }, {}));

  // élève choisi introuvable (fiche fusionnée ou supprimée depuis) : on retombe sur le premier de la liste
  const student = accounts.find((a) => a.id === studentId) ?? accounts[0];
  // Réduction accordée par la Direction : type (taux) + motif, appliquée aux frais de scolarité
  const reductionOf = (a) => reductionFor(a, reductionTypes);
  const manuals = useMemo(() => loadManuals().manuals, []);
  const fees = feesFor(student, manuals);
  // Articles et services vendus à l'élève : prix fixé au catalogue, réglés comme les autres échéances
  const items = useMemo(() => [
    ...studentDues({ ...student, reduction: reductionOf(student) }, fees, settings, TODAY),
    ...(student.extras ?? []).map((x) => ({ ...x, status: student.paid.includes(x.key) ? 'PAYE' : 'ECHU' })),
  ], [student, fees, settings, reductionTypes]);
  const [sale, setSale] = useState({ articleId: '', qty: 1 });
  const article = articles.find((a) => a.id === sale.articleId);
  const addArticle = () => {
    const key = `ART-${Date.now()}`;
    const extra = { key, label: `${article.label}${sale.qty > 1 ? ` × ${sale.qty}` : ''}`, amount: article.price * sale.qty, journal: article.journal, due: TODAY };
    setAccounts(accounts.map((a) => (a.id === student.id ? { ...a, extras: [...(a.extras ?? []), extra] } : a)));
    setSelected([...keys, key]);
    setSale({ articleId: '', qty: 1 });
  };
  const keys = selected ?? defaultSelection(items);
  const chosen = items.filter((i) => keys.includes(i.key) && !['PAYE', 'EXONERE'].includes(i.status));
  const total = chosen.reduce((s, i) => s + i.amount, 0);
  const errors = validateInstrument(instrument);
  const overdue = items.filter((i) => i.status === 'ECHU');

  const pick = (id) => { setStudentId(id); setSelected(null); setReceipts(null); setInstrument({ method: 'ESPECES', ref: '', bank: '' }); setBearer({ role: 'PARENT', name: '' }); };
  const toggle = (key) => setSelected(keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]);
  const months = items.filter((i) => i.journal === 'ECOLAGE');
  const others = items.filter((i) => i.journal !== 'ECOLAGE' && !i.key.startsWith('ART-'));
  const extras = items.filter((i) => i.key.startsWith('ART-'));
  const unpaidMonths = months.filter((m) => !['PAYE', 'EXONERE'].includes(m.status));

  const [busy, setBusy] = useState(false); // un seul encaissement à la fois (double clic)
  // impression automatique du ticket (réglage de cet ordinateur, activé par défaut)
  const [autoPrint, setAutoPrintState] = useState(() => { try { return localStorage.getItem('ent-impression-auto') !== 'non'; } catch { return true; } });
  const setAutoPrint = (v) => { setAutoPrintState(v); try { localStorage.setItem('ent-impression-auto', v ? 'oui' : 'non'); } catch { /* rien */ } };
  useEffect(() => { if (receipts?.length && autoPrint) { const t = setTimeout(printTickets, 400); return () => clearTimeout(t); } return undefined; }, [receipts]);
  const [numErr, setNumErr] = useState('');
  const collect = async () => {
    if (busy) return;
    setBusy(true); setNumErr('');
    // numéros attribués par le serveur (100_connexion.sql) : deux postes ne reçoivent jamais le même ;
    // avant cette mise à jour du serveur, ou sans version en ligne : suite du journal de ce poste
    const next = { ...counter }; const fromServer = {};
    if (ONLINE) {
      for (const j of [...new Set(chosen.map((c) => c.journal))]) {
        const { data, error } = await supabase.rpc('ent_next_receipt', { p_series: `${RECEIPT_PREFIX[j]}-${SITE_CODES[activeSite()]}`, p_floor: counter[j] ?? 0 });
        if (!error && Number.isInteger(data)) fromServer[j] = data;
        else if (error && !/ent_next_receipt|PGRST202|function/i.test(`${error.code} ${error.message}`)) { setNumErr('Numéro de reçu indisponible (réseau ?) : rien n\'a été encaissé, réessayez.'); setBusy(false); return; }
      }
    }
    const r = buildReceipts(items, keys, instrument, (j) => fromServer[j] ?? ++next[j]);
    setAccounts(accounts.map((a) => (a.id === student.id ? { ...a, paid: [...a.paid, ...chosen.map((c) => c.key)] } : a)));
    const day = catchUp.on ? catchUp.date : TODAY;
    const time = catchUp.on ? '' : new Date().toTimeString().slice(0, 5);
    const at = catchUp.on ? `${day.split('-').reverse().join('/')} (reçu papier n° ${catchUp.paper.trim()})` : `${day.split('-').reverse().join('/')} ${time}`;
    setReceipts(r);
    setReceiptsBearer(bearerLabel);
    setReceiptsAt(at);
    onCollected?.(r.map((x) => ({ ...x, date: day, time, at, studentId: student.id, student: student.name, cls: student.cls, bearer: bearerLabel, cashier, status: 'VALIDE', ...(catchUp.on ? { catchUp: true, paperRef: catchUp.paper.trim() } : {}) })));
    if (catchUp.on) logActivity({ who: cashier, role: 'DIRECTION', kind: 'CAISSE', student: student.name, text: `Paiement enregistré après coup : reçu papier n° ${catchUp.paper.trim()} du ${day.split('-').reverse().join('/')} (${formatAr(total)})` });
    setCatchUp({ on: false, date: '', paper: '' });
    setSelected([]);
    setBusy(false);
  };

  const matches = accounts.filter((a) => (!cls || a.cls === cls) && `${a.name} ${familyText(a)}`.toLowerCase().includes(query.toLowerCase()));
  const defaultPayer = payerOf(student) ?? '';
  const bearerName = bearer.role === 'ELEVE' ? student.name : (bearer.name || (bearer.role === 'PARENT' ? defaultPayer : '')).trim();
  const bearerLabel = bearerName ? `${bearerName} (${BEARERS.find((b) => b.id === bearer.role).label.split(' (')[0].toLowerCase()})` : '';

  return (
    <div className="grid gap-5 xl:grid-cols-[260px_1fr_340px] xl:items-start">
      <Card title="Élève">
        <label className="block text-xs font-medium text-slate-600">Classe
          <select value={cls} onChange={(e) => setCls(e.target.value)} className={`mt-1 w-full ${inputCls}`}>
            <option value="">Toutes les classes</option>
            {cashClasses().map((c) => <option key={c} value={c}>{c} ({accounts.filter((a) => a.cls === c).length})</option>)}
          </select>
        </label>
        <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Rechercher un élève ou une famille" placeholder="Nom de l'élève ou de la famille…" className={`mt-2 w-full ${inputCls}`} />
        <p className="mt-2 text-[11px] text-slate-500">{matches.length} élève{matches.length > 1 ? 's' : ''}</p>
        <ul className="-mx-2 mt-1 max-h-[420px] space-y-0.5 overflow-y-auto">
          {matches.map((a) => (
            <li key={a.id}>
              <button onClick={() => pick(a.id)} className={`w-full rounded-md px-2 py-1.5 text-left text-sm ${a.id === student?.id ? 'bg-navy-50 font-medium text-navy-900' : 'hover:bg-slate-50'}`}>
                {sn(a.name)}
                <span className="block text-xs font-normal text-slate-500">{a.cls}{isNewStudent(a) ? (a.enrolledOn > '2026-09-01' ? ` · arrivé.e le ${fmtDate(a.enrolledOn)}` : ' · nouvel élève') : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <Card
        title={student.name}
        subtitle={`${student.cls}${familyText(student) ? ` · ${familyText(student)}` : ''}${isNewStudent(student) ? ` · nouvel élève${student.enrolledOn > '2026-09-01' ? ` : compte ouvert au ${fmtDate(student.enrolledOn)}` : ''}` : ''}`}
        action={overdue.length > 0 ? <Badge tone="red">{overdue.length} échéance{overdue.length > 1 ? 's' : ''} échue{overdue.length > 1 ? 's' : ''}</Badge> : <Badge tone="green">À jour</Badge>}
      >
        {reductionOf(student) && (
          <p className="mb-3 rounded-lg bg-sage-50 px-3 py-2 text-xs text-sage-700">Réduction accordée par la Direction : <strong>{reductionOf(student).label}</strong> ({reductionText(reductionOf(student).rates)}) · {student.reduction.motif}</p>
        )}
        <div className="mb-3 flex flex-wrap gap-2">
          <Button variant="secondary" className="!py-1 text-xs" onClick={() => setSelected(defaultSelection(items))}>Proposition : tout l'échu</Button>
          <Button variant="secondary" className="!py-1 text-xs" onClick={() => setSelected(items.filter((i) => !['PAYE', 'EXONERE'].includes(i.status) && (i.journal !== 'ECOLAGE' || i.due <= '2026-12-31')).map((i) => i.key))}>Jusqu'à décembre (1er trimestre)</Button>
          <Button variant="secondary" className="!py-1 text-xs" onClick={() => setSelected(items.filter((i) => !['PAYE', 'EXONERE'].includes(i.status)).map((i) => i.key))}>Toute l'année</Button>
          <Button variant="ghost" className="!py-1 text-xs" onClick={() => setSelected([])}>Tout décocher</Button>
        </div>

        <p className="mb-1.5 text-xs font-semibold text-slate-500">Frais de scolarité — {months.length} mois ({unpaidMonths.length} restant{unpaidMonths.length > 1 ? 's' : ''})</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {months.map((m) => <DueTile key={m.key} item={m} checked={keys.includes(m.key)} onToggle={() => toggle(m.key)} />)}
        </div>
        <p className="mb-1.5 mt-4 text-xs font-semibold text-slate-500">Frais annuels et examens</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {others.map((m) => <DueTile key={m.key} item={m} checked={keys.includes(m.key)} onToggle={() => toggle(m.key)} />)}
        </div>
        {extras.length > 0 && (
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {extras.map((m) => <DueTile key={m.key} item={m} checked={keys.includes(m.key)} onToggle={() => toggle(m.key)} />)}
          </div>
        )}
        <p className="mb-1.5 mt-4 text-xs font-semibold text-slate-500">Articles et services (tarifs fixés par la Direction)</p>
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2">
          <select value={sale.articleId} onChange={(e) => setSale({ ...sale, articleId: e.target.value })} aria-label="Article ou service" className={`min-w-0 flex-1 ${inputCls}`}>
            <option value="">Article ou service…</option>
            {articles.filter((a) => a.active && a.price > 0).map((a) => <option key={a.id} value={a.id}>{a.group} — {a.label} ({formatAr(a.price)} {a.unit})</option>)}
          </select>
          <label className="text-xs text-slate-600">Qté <input type="number" min={1} max={20} value={sale.qty} onChange={(e) => setSale({ ...sale, qty: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })} className={`ml-1 w-16 ${inputCls}`} /></label>
          {article && <span className="text-sm font-semibold tabular-nums">{formatAr(article.price * sale.qty)}</span>}
          <Button variant="secondary" className="!py-1 text-xs" disabled={!article} onClick={addArticle}>Ajouter à l'encaissement</Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Chaque échéance, article ou service se règle en entier : pas de paiement partiel. Un ticket est toujours imprimé.</p>
      </Card>

      <div className="space-y-5">
        <Card title="Règlement">
          {chosen.length === 0 ? <p className="text-sm text-slate-500">Cochez les échéances à régler.</p> : (
            <ul className="space-y-1 text-sm">
              {Object.keys(JOURNALS).map((j) => {
                const lines = chosen.filter((c) => c.journal === j);
                if (!lines.length) return null;
                return (
                  <li key={j} className="rounded-md bg-slate-50 p-2">
                    <div className="flex items-center justify-between"><Badge tone={JOURNALS[j].tone}>{JOURNALS[j].label}</Badge><span className="font-medium tabular-nums">{formatAr(lines.reduce((s, l) => s + l.amount, 0))}</span></div>
                    <p className="mt-1 text-xs text-slate-500">{lines.map((l) => l.label).join(' · ')}</p>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-3 flex items-baseline justify-between border-t border-slate-100 pt-3">
            <span className="text-sm text-slate-600">Total</span>
            <span className="text-xl font-semibold tabular-nums text-navy-900">{formatAr(total)}</span>
          </div>

          <fieldset className="mt-4">
            <legend className="text-xs font-medium text-slate-600">Mode de paiement</legend>
            <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
              {Object.entries(PAYMENT_METHODS).map(([k, m]) => (
                <button key={k} type="button" aria-pressed={instrument.method === k} onClick={() => setInstrument({ method: k, ref: '', bank: '' })}
                  className={`rounded-md py-1.5 text-sm font-medium ${instrument.method === k ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}>{m.label}</button>
              ))}
            </div>
          </fieldset>
          {PAYMENT_METHODS[instrument.method].needsRef && (
            <div className="mt-3 space-y-2">
              <label className="block text-xs text-slate-600">{PAYMENT_METHODS[instrument.method].refLabel}
                <input value={instrument.ref} onChange={(e) => setInstrument({ ...instrument, ref: e.target.value })}
                  inputMode={instrument.method === 'CHEQUE' ? 'numeric' : 'text'} className={`mt-1 w-full ${inputCls}`} />
              </label>
              <label className="block text-xs text-slate-600">Banque
                <select value={instrument.bank} onChange={(e) => setInstrument({ ...instrument, bank: e.target.value })} className={`mt-1 w-full ${inputCls}`}>
                  <option value="">Choisir…</option>{BANKS.map((b) => <option key={b}>{b}</option>)}
                </select>
              </label>
              {instrument.ref && errors.map((e) => <p key={e} className="text-xs text-red-700">{e}</p>)}
            </div>
          )}
          <fieldset className="mt-4 space-y-2">
            <legend className="text-xs font-medium text-slate-600">Paiement remis par</legend>
            <select value={bearer.role} onChange={(e) => setBearer({ role: e.target.value, name: '' })} aria-label="Paiement remis par" className={`w-full ${inputCls}`}>
              {BEARERS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
            {bearer.role !== 'ELEVE' && (
              <input value={bearer.name} onChange={(e) => setBearer({ ...bearer, name: e.target.value })}
                aria-label="Nom de la personne qui remet le paiement" placeholder={bearer.role === 'PARENT' && defaultPayer ? defaultPayer : 'Nom et prénom'} className={`w-full ${inputCls}`} />
            )}
            {!bearerName && <p className="text-xs text-red-700">Indiquer le nom de la personne qui remet le paiement.</p>}
          </fieldset>
          {canCatchUp && <fieldset className="mt-4 rounded-lg border border-slate-200 p-2">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input type="checkbox" checked={catchUp.on} onChange={(e) => setCatchUp({ ...catchUp, on: e.target.checked })} />
              Paiement déjà reçu (reçu papier) : à enregistrer après coup
            </label>
            {catchUp.on && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <label className="text-xs text-slate-600">Reçu le<input type="date" max={TODAY} value={catchUp.date} onChange={(e) => setCatchUp({ ...catchUp, date: e.target.value })} className={`mt-1 w-full ${inputCls}`} /></label>
                <label className="text-xs text-slate-600">N° du reçu papier<input value={catchUp.paper} onChange={(e) => setCatchUp({ ...catchUp, paper: e.target.value })} className={`mt-1 w-full ${inputCls}`} /></label>
                <p className="col-span-2 text-[11px] text-slate-500">L'argent est déjà rentré : ce paiement ne compte pas dans les espèces de la caisse du jour, mais il apparaît dans le journal et l'export du mois de sa date.</p>
                {(!catchUp.date || catchUp.date > TODAY || !catchUp.paper.trim()) && <p className="col-span-2 text-xs text-red-700">Indiquer la date (passée) et le numéro du reçu papier.</p>}
              </div>
            )}
          </fieldset>}
          {closed && !catchUp.on && <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">La caisse du jour est clôturée : les encaissements reprennent demain.</p>}
          {!online && <p className="mt-3 rounded-lg bg-red-50 p-2 text-xs text-red-800">Hors connexion : l'encaissement est désactivé pour éviter les doublons de reçus. Reconnectez-vous (clé 4G ou partage de connexion).</p>}
          {/* sur téléphone, le bouton reste visible en bas de l'écran */}
          <div className="sticky bottom-0 z-10 -mx-5 mt-4 border-t border-slate-200 bg-white px-5 py-2 sm:static sm:mx-0 sm:border-0 sm:p-0">
            <Button className="w-full !py-3 sm:!py-2" disabled={busy || !online || (closed && !catchUp.on) || !chosen.length || errors.length > 0 || !bearerName || (catchUp.on && (!catchUp.date || catchUp.date > TODAY || !catchUp.paper.trim()))} onClick={collect}>
              {busy ? 'Enregistrement…' : <>{catchUp.on ? 'Enregistrer le paiement' : 'Encaisser'} {total > 0 && formatAr(total)}</>}
            </Button>
            {numErr && <p role="alert" className="mt-1 text-xs text-red-700">{numErr}</p>}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Un reçu est édité par journal (frais de scolarité, frais annexes, droits d'examen).</p>
        </Card>

        {receipts && (
          <Card title={`Reçu${receipts.length > 1 ? 's' : ''} — format ticket de caisse`} subtitle="Imprimante thermique 80 mm · un ticket par journal"
            action={<Button variant="secondary" onClick={printTickets}>Imprimer le ticket</Button>}>
            <label className="mb-3 flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={autoPrint} onChange={(e) => setAutoPrint(e.target.checked)} />Impression automatique du ticket à chaque encaissement (sur cet ordinateur)</label>
            <div className="ticket-print flex flex-col items-center gap-4 rounded-xl bg-slate-100 py-4">
              {receipts.map((r) => <ReceiptTicket key={r.number} receipt={r} student={student} payer={receiptsBearer} cashier={cashier} at={receiptsAt} />)}
            </div>
            {/* reçu officiel A4 : attestation durable (employeur, mutuelle), à imprimer ou à joindre à un e-mail */}
            <div className="mt-3 flex flex-wrap gap-2">
              {receipts.map((r) => <Button key={r.number} variant="secondary" className="text-xs" onClick={() => downloadOfficialReceipt({ ...r, student: student.name, cls: student.cls, bearer: receiptsBearer, cashier, at: receiptsAt, status: 'VALIDE' })}>Télécharger le reçu officiel (PDF){receipts.length > 1 ? ` · ${r.number}` : ''}</Button>)}
            </div>
            <p className="mt-2 text-xs text-slate-500">Reçu officiel au format A4 : à imprimer, ou à joindre à un e-mail pour les parents qui en ont besoin.</p>
          </Card>
        )}
      </div>
    </div>
  );
}

// Aucun élève chargé (version en ligne avant l'envoi de la liste des élèves) : rien à encaisser, pas d'écran cassé.
export default function CollectPayment(props) {
  if (!(props.accounts ?? CASH_ACCOUNTS).length) return (
    <Card title="Encaisser">
      <p className="text-sm text-slate-700">Aucun élève pour l'instant : la liste des élèves n'est pas encore chargée. Dès qu'elle l'est (Importer et sauvegarder), les comptes des familles apparaissent ici.</p>
    </Card>
  );
  return <CollectPaymentInner {...props} />;
}
