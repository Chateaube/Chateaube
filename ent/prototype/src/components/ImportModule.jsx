import { ONLINE } from '../online/client.js';
import React, { useMemo, useRef, useState } from 'react';
import { csvCell } from '../rules/csv.js';
import { Badge, Button, Card, Stat } from './ui.jsx';
import { parseTable, analyzeStudents, parseAssignments, teacherCount, byTeacher } from '../rules/importer.js';
import { loadImport, saveImport, clearImport, currentStudents } from '../importStore.js';
import { activeSite } from '../site.js';
import { resetDemoState } from '../demoData.js';
import { hoursByClass, checkAgainstAssignments } from '../rules/timetableImport.js';
import { importedAssignments } from '../assignments.js';
import { saveFile } from '../download.js';
import { readXlsx } from '../xlsxRead.js';
import { bookToImport, withExtras, SHEET_NAMES } from '../rules/templateImport.js';
import { loadMockExams, saveMockExams } from '../mockExamStore.js';
import { saveInventory } from '../careStore.js';
import BackupCard from './BackupCard.jsx';
import { askConfirm } from './Dialogs.jsx';
import { sameOperation, withoutRepeated, withoutTwins, uniqueIds } from '../rules/cashMerge.js';
import { keepEdits } from '../rules/labels.js';
import { closest } from '../rules/nameMatch.js';
import { isEduFinance, readEduFinance, matcher } from '../rules/eduFinanceImport.js';
import { readStored, writeStored } from '../persist.js';
import { takeIntent } from '../navIntent.js';
import { CLASS_FEES } from '../data/accounting.js';
import { loadMovements } from '../cashStore.js';
import { accountsKey } from './CollectPayment.jsx';
import { loadStudentLock, saveStudentLock } from '../rules/studentLock.js';
import { fillMatricules } from '../rules/enrollment.js';

// Onglets du modèle pris en compte dès maintenant ; les autres seront repris par la version serveur
const fold = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const USED = { '4 Emploi du temps': 'emploi du temps', '1 Élèves': 'fiches élèves', '2 Responsables': 'responsables des élèves', '3 Personnel': 'professeurs et enseignements', '6 Notes officielles 1re': 'projection au bac', '10 Inventaire': 'inventaire', '7 Paiements': 'comptes des élèves et caisse', '11 Dépenses': 'dépenses (trésorerie)' };

/** Compte rendu de l'emploi du temps lu : cours, lignes à corriger, chevauchements, heures par classe. */
function TimetableReport({ t }) {
  const hours = hoursByClass(t.slots);
  const fmt = (h) => String(Math.round(h * 100) / 100).replace('.', ',');
  return (
    <div className="mt-3 rounded-xl border border-slate-200 p-3 text-sm">
      <p className="font-semibold text-navy-900">Emploi du temps : {t.slots.length} cours lus{t.slots.some((x) => x.week) ? ` (dont ${t.slots.filter((x) => x.week).length} en semaine A ou B)` : ''}</p>
      {t.errors.length > 0 && <div className="mt-1 rounded-md bg-red-50 p-2 text-xs text-red-800"><p className="font-semibold">{t.errors.length} ligne{t.errors.length > 1 ? 's' : ''} à corriger (non importée{t.errors.length > 1 ? 's' : ''})</p>{t.errors.slice(0, 12).map((e) => <p key={e}>· {e}</p>)}</div>}
      {t.warnings.length > 0 && <div className="mt-1 rounded-md bg-amber-50 p-2 text-xs text-amber-900"><p className="font-semibold">À vérifier : {t.warnings.length} chevauchement{t.warnings.length > 1 ? 's' : ''}</p>{t.warnings.slice(0, 12).map((w) => <p key={w}>· {w}</p>)}</div>}
      {(() => {
        const list = importedAssignments();
        const gaps = list.length ? checkAgainstAssignments(t.slots, list) : []; // pas encore de liste importée : rien à comparer
        return gaps.length > 0 && <div className="mt-1 rounded-md bg-amber-50 p-2 text-xs text-amber-900"><p className="font-semibold">Écarts avec la liste des enseignements : {gaps.length}</p>{gaps.slice(0, 15).map((g) => <p key={g}>· {g}</p>)}</div>;
      })()}
      <p className="mt-2 text-xs text-slate-600">Heures par semaine : {Object.entries(hours).map(([c, h]) => `${c} ${fmt(h.A)} h${h.A !== h.B ? ` (B : ${fmt(h.B)} h)` : ''}`).join(' · ')}</p>
    </div>
  );
}

const keepFees = () => Boolean(readStored('ent-k-tarifs-reels-v1') || readStored('ent-k-tarifs'));
/** Compte rendu de l'export EduFinance avant de reprendre la caisse. */
function EduFinanceCard({ edu, hasStudents, onApply, onCancel }) {
  const fmt = (n) => new Intl.NumberFormat('fr-FR').format(n);
  const sum = (l) => fmt(l.reduce((s, x) => s + x.amount, 0));
  const had = new Set((loadImport()?.payments?.movements ?? []).map((m) => m.id)); const before = loadImport()?.payments?.movements ?? [];
  const fresh = edu.movements.filter((m) => !had.has(m.id) && !before.some((o) => sameOperation(o, m))).length;
  const lastDay = edu.movements.map((m) => m.date).sort().at(-1);
  // droits d'examen présents dans les deux : ils compteraient deux fois
  const exams = edu.movements.filter((m) => m.journal === 'DROITS_EXAMEN');
  const examsHere = (loadMovements() ?? []).filter((m) => m.journal === 'DROITS_EXAMEN' && m.dir === 'IN').length;
  const byCat = edu.expenses.reduce((m, x) => ({ ...m, [x.category]: (m[x.category] ?? 0) + x.amount }), {});
  return (
    <Card title={`Caisse EduFinance — année ${edu.year ?? '?'}`} subtitle="Rien n'est enregistré avant « Reprendre la caisse »">
      <ul className="space-y-1 text-sm text-slate-800">
        <li className="font-semibold">{fresh} encaissement(s) pas encore dans l'ENT · dernier paiement dans ce fichier : {lastDay ? lastDay.split('-').reverse().join('/') : '—'}</li>
        <li>Tarifs : {keepFees() ? 'ceux de l\'ENT sont gardés' : `${edu.fees.length} classes`}{edu.unmappedClasses.length > 0 && <span className="text-amber-800"> · classe(s) non reconnue(s), à préciser : {edu.unmappedClasses.join(', ')}</span>}</li>
        <li>Élèves : {edu.matched.exact + edu.matched.proche} rapprochés sur {edu.students} ({edu.matched.exact} identiques, {edu.matched.proche} au nom très proche)</li>
        <li>Encaissements : {edu.movements.length} ({sum(edu.movements)} Ar), frais cochés « réglé » sur les comptes</li>
        <li>Dépenses : {edu.expenses.length} ({sum(edu.expenses)} Ar) · versements en banque mis à part : {edu.transfers.length} ({sum(edu.transfers)} Ar)</li>
        <li className="text-xs text-slate-600">{Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `${c} ${fmt(v)} Ar`).join(' · ')}</li>
      </ul>
      {exams.length > 0 && examsHere > 0 && <p className="mt-2 rounded-md bg-red-50 p-2 text-sm text-red-800">Attention : ce fichier contient {exams.length} droit(s) d'examen ({sum(exams)} Ar) et l'ENT en a déjà {examsHere}. S'il s'agit des mêmes, ils seraient comptés deux fois : n'importez pas avant d'avoir vérifié.</p>}
      {edu.unmatched.length > 0 && (
        <details className="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-950">
          <summary className="font-semibold">{edu.unmatched.length} élève(s) d'EduFinance absents de la liste des élèves : leurs paiements restent dans l'historique, sans compte coché</summary>
          <ul className="mt-1 columns-1 sm:columns-2">{edu.unmatched.map((u) => <li key={u.name}>{u.name}{u.cls ? ` (${u.cls})` : ''}</li>)}</ul>
          <p className="mt-1">Corrigez l'orthographe dans le classeur des élèves (ou ajoutez l'élève), réimportez-le, puis reprenez la caisse à nouveau : rien n'est compté deux fois.</p>
        </details>
      )}
      {!hasStudents && <p className="mt-2 text-sm font-medium text-red-700">Importez d'abord le classeur des élèves : les paiements se rattachent à leurs comptes.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={!hasStudents} onClick={onApply}>Reprendre la caisse</Button>
        <Button variant="secondary" onClick={onCancel}>Annuler</Button>
      </div>
    </Card>
  );
}

function TemplateZone({ onBook, onEdu, extras }) {
  const file = useRef(null);
  const [err, setErr] = useState('');
  return (
    <Card title="Importer le modèle Excel" subtitle="Le classeur « modele-import-chateaubriand.xlsx » rempli (onglets 1 à 11), l'export de la caisse EduFinance, ou seulement le fichier de l'emploi du temps (onglet « EDT à importer »). Les lignes « Exemple » sont ignorées.">
      <input ref={file} type="file" accept=".xlsx" className="hidden" onChange={async (e) => {
        const f = e.target.files[0]; e.target.value = ''; if (!f) return;
        try { setErr(''); const book = await readXlsx(await f.arrayBuffer()); if (isEduFinance(book)) onEdu(book); else onBook(bookToImport(book)); } catch (x) { setErr(x.message); }
      }} />
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => file.current.click()}>Choisir le fichier Excel (.xlsx)</Button>
        <a href="https://chateaube.github.io/Chateaube/ent/modeles/modele-import-chateaubriand.xlsx" target="_blank" rel="noreferrer" className="text-sm font-medium text-navy-500 underline">Télécharger le modèle vide</a>
      </div>
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
      {extras && (
        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
          {SHEET_NAMES.map((n) => (
            <li key={n} className="flex items-center justify-between gap-2 px-3 py-1.5">
              <span>{n} <span className="text-slate-500">· {extras.counts[n] ?? 0} ligne{(extras.counts[n] ?? 0) > 1 ? 's' : ''}</span></span>
              {!extras.counts[n] ? <Badge>vide — ignoré</Badge> : USED[n] ? <Badge tone="green">{USED[n]}</Badge> : <Badge tone="slate">gardé pour la version en ligne</Badge>}
            </li>
          ))}
        </ul>
      )}
      {extras?.payments?.errors.length > 0 && (
        <div className="mt-2 rounded-md bg-red-50 p-2 text-xs text-red-800">
          <p className="font-semibold">Paiements : {extras.payments.errors.length} ligne{extras.payments.errors.length > 1 ? 's' : ''} à corriger (non reprise{extras.payments.errors.length > 1 ? 's' : ''})</p>
          {extras.payments.errors.slice(0, 12).map((e) => <p key={e}>· {e}</p>)}
        </div>
      )}
      {extras?.officialErrors?.length > 0 && <p className="mt-2 text-xs text-red-700">{extras.officialErrors.slice(0, 5).join(' ')}</p>}
      {extras?.timetable && <TimetableReport t={extras.timetable} />}
      {extras && <p className="mt-2 text-xs text-slate-500">Vérifiez ci-dessous les élèves et les professeurs, puis cliquez sur « Importer ».</p>}
    </Card>
  );
}

// Import des données existantes (Direction, Bureau) : UN seul fichier, le modèle Excel de l'école.
// Un onglet vide est ignoré (on peut n'importer que les élèves). Vérifier, puis importer.
// Les données restent dans CE navigateur : elles ne sont ni publiées ni partagées. Sauvegarde en bas de page.

const fmt = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');
const ORDER = ['6e', '5e', '4e', '3e', '2de', '1re Générale', '1re STMG', 'Terminale Générale', 'Terminale STMG'];

import { studentId, mergeStudents } from '../rules/studentMerge.js';
export { mergeStudents };

export default function ImportModule({ role = 'DIRECTION' }) {
  const [storage, setStorage] = useState(null); // 'LOCAL' ou 'MEMORY' après un import
  const [current, setCurrent] = useState(loadImport);
  const [studentsText, setStudentsText] = useState('');
  const [staffText, setStaffText] = useState('');
  const [filter, setFilter] = useState('issues');
  // message laissé avant le rechargement qui suit un import
  const [done, setDone] = useState(() => { try { const f = JSON.parse(sessionStorage.getItem('ent-flash')); if (f?.screen === 'import') { sessionStorage.removeItem('ent-flash'); return f.text; } } catch { /* rien */ } return null; });
  const [renumber, setRenumber] = useState(true);
  // Onglets à reprendre : au premier import, tout ; à un réimport, ce qui remplacerait des corrections faites
  // dans l'ENT (répartition des classes, notes officielles de 1re, inventaire) est décoché par défaut.
  // quelques élèves d'un essai (moins de 20) : traité comme un premier import, tout est coché
  const [skip, setSkip] = useState(() => new Set(current?.students?.length >= 20 ? ['staff', 'official', 'inventory'] : []));
  const [lockOn, setLockOn] = useState(() => Boolean(loadStudentLock()));
  const studentsLocked = lockOn && Boolean(current?.students?.length); // liste verrouillée : élèves jamais réimportés
  const unlock = () => { saveStudentLock(null); setLockOn(false); };
  const use = (k) => !skip.has(k) && !(k === 'students' && studentsLocked);
  const [showImport, setShowImport] = useState(() => Boolean(takeIntent('import')?.open)); // « Mettre à jour avec EduFinance » (caisse)
  const [extras, setExtras] = useState(null);
  const [edu, setEdu] = useState(null); // export EduFinance lu, en attente de « Reprendre la caisse »
  const applyEdu = () => {
    const imp = loadImport();
    // tarifs réels par classe (le plan de paiement de chaque classe est gardé)
    // tarifs réels déjà fixés dans l'ENT : jamais remplacés par ceux d'EduFinance
    if (!keepFees()) writeStored('ent-k-tarifs', [...CLASS_FEES].map((f) => ({ ...f, ...(edu.fees.find((x) => x.cls === f.cls) ?? {}) })));
    // paiements : frais réglés par élève + historique de caisse (versements en banque compris)
    const transfers = edu.transfers.map((x) => ({ id: x.id, date: x.date, time: '16:00', agent: 'Reprise EduFinance', dir: 'OUT', nature: 'Dépôt en banque', journal: 'ECOLAGE', label: x.ref ? `${x.label} (${x.ref})` : x.label, method: 'Espèces', amount: x.amount }));
    const paid = { ...(imp.payments?.paid ?? {}) };
    Object.entries(edu.paid).forEach(([k, v]) => { paid[k] = [...new Set([...(paid[k] ?? []), ...v])]; });
    const others = (imp.payments?.movements ?? []).filter((m) => !String(m.id).startsWith('edu-'));
    // paiements et sorties déjà repris du modèle Excel (même n° PAY / SOR) : remplacés par ceux d'EduFinance, pas doublés
    const eduAll = [...edu.movements, ...transfers, ...edu.expenses];
    saveImport({ ...imp, payments: { ...imp.payments, paid, movements: uniqueIds([...withoutRepeated(others, eduAll), ...edu.movements, ...keepEdits(transfers, imp.payments?.movements ?? [])].sort((a, b) => a.date.localeCompare(b.date))) } });
    // comptes déjà enregistrés sur cet appareil : on y ajoute les frais réglés
    const accKey = accountsKey(); const accs = readStored(accKey);
    if (accs) writeStored(accKey, accs.map((a) => { const k = `${a.name}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim(); return edu.paid[k] ? { ...a, paid: [...new Set([...(a.paid ?? []), ...edu.paid[k]])] } : a; }));
    // dépenses de l'année (une reprise précédente est remplacée, les dépenses saisies dans l'ENT sont gardées)
    writeStored('ent-s-depenses', [...withoutRepeated((readStored('ent-s-depenses') ?? []).filter((x) => !String(x.id).startsWith('edu-')), eduAll), ...keepEdits(edu.expenses, readStored('ent-s-depenses') ?? [])]);
    const sum = (l) => new Intl.NumberFormat('fr-FR').format(l.reduce((s, x) => s + x.amount, 0));
    try { sessionStorage.setItem('ent-flash', JSON.stringify({ screen: 'import', text: `Caisse EduFinance reprise : ${edu.movements.length} encaissements (${sum(edu.movements)} Ar), ${edu.expenses.length} dépenses (${sum(edu.expenses)} Ar) et ${edu.transfers.length} versements en banque. Les frais réglés sont cochés sur les comptes des élèves.` })); } catch { /* indisponible */ }
    window.location.reload();
  };
  // paiements dont le nom n'est pas dans la liste : la Direction choisit l'élève (proposé si un seul ressemble nettement)
  const [attach, setAttach] = useState({});
  const unknown = useMemo(() => {
    const moves = extras?.payments?.movements ?? []; if (!moves.length || !current?.students?.length) return [];
    const known = [...current.students, ...(current.profiles ?? []).filter((x) => !x.deleted)];
    const full = (x) => fold(`${x.lastName} ${x.firstName}`); const names = [...new Set(known.map(full))]; const set = new Set(names);
    const mats = new Set(known.map((x) => String(x.number ?? x.id ?? '').trim().toUpperCase()).filter(Boolean)); const near = matcher(known);
    const mine = new Set((extras.studentsTsv ? analyzeStudents(parseTable(extras.studentsTsv).rows).students : []).map((x) => full(x.student)));
    const out = new Map();
    moves.forEach((m) => { if (set.has(m.student) || mine.has(m.student) || (m.mat && mats.has(m.mat)) || near(m.student).student) return; const o = out.get(m.student) ?? { name: m.student, n: 0, total: 0 }; o.n += 1; o.total += m.amount; out.set(m.student, o); });
    return [...out.values()].map((o) => ({ ...o, ...closest(o.name, names) }));
  }, [extras, current]);
  const chosen = (u) => attach[u.name] ?? u.best;
  const onBook = (res) => { setAttach({}); setExtras(res); if (res.studentsTsv) setStudentsText(res.studentsTsv); if (res.staffTsv) setStaffText(res.staffTsv); setDone(null); };

  const analysis = useMemo(() => (studentsText.trim() ? analyzeStudents(parseTable(studentsText).rows) : null), [studentsText]);
  const assignments = useMemo(() => (staffText.trim() ? parseAssignments(parseTable(staffText).rows) : null), [staffText]);
  const count = (lvl) => analysis?.students.filter((s) => s.issues.some((i) => i.level === lvl)).length ?? 0;
  const issueTypes = useMemo(() => {
    const m = {};
    analysis?.students.forEach((s) => s.issues.forEach((i) => { const k = i.text.replace(/« .* »/, '«…»').replace(/\(ligne \d+\)/, ''); m[k] = (m[k] ?? 0) + 1; }));
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [analysis]);
  const shown = analysis?.students.filter((s) => (filter === 'all' ? true : filter === 'errors' ? s.issues.some((i) => i.level === 'error')
    : s.issues.some((i) => !i.text.startsWith('Aucun responsable')))) ?? [];

  const doImport = async () => {
    // l'emploi du temps de l'année ne se remplace que par la Direction, et après confirmation
    let newTimetable = Boolean(extras?.timetable?.slots.length);
    if (newTimetable && role !== 'DIRECTION') newTimetable = false;
    else if (newTimetable && current?.timetable?.length && !(await askConfirm(`Remplacer l'emploi du temps actuel (${current.timetable.length} cours) par celui du fichier (${extras.timetable.slots.length} cours) ?`))) newTimetable = false;
    // rang de chaque élève dans le fichier (ordre d'inscription) : les matricules ajoutés suivent cet ordre
    const ranks = new Map((analysis?.students ?? []).map((x, i) => [studentId(x.student), i]));
    const fileRank = (x) => ranks.get(studentId(x));
    const data = {
      // le reste de l'import actuel est gardé (fiches modifiées dans l'ENT, etc.)
      ...(current ?? {}),
      // même date d'import qu'avant : les comptes de la caisse (réductions, encaissements, droits d'examen) sont gardés
      importedAt: current?.importedAt,
      // Réimport : fusion, jamais d'effacement — un élève déjà importé (même nom, même date de naissance) est
      // mis à jour, un nouveau est ajouté, ceux qui ne figurent pas dans ce fichier sont gardés.
      students: analysis && use('students') ? fillMatricules(mergeStudents(current?.students ?? [], withExtras(analysis.students.map((s) => (renumber && s.student.suggestedNumber ? { ...s.student, number: s.student.suggestedNumber } : s.student)), extras ?? {})), fileRank, { site: activeSite() }).students : current?.students ?? [],
      assignments: (use('staff') ? assignments : null) ?? current?.assignments ?? [],
      // emploi du temps : le nouveau remplace l'ancien en entier (c'est la semaine type de l'année)
      timetable: newTimetable ? extras.timetable.slots : current?.timetable ?? null,
      // paiements déjà reçus : l'onglet 7 rempli remplace la reprise précédente (c'est la liste de l'année)
      payments: current?.payments ?? null,
    };
    let payNote = '';
    if (use('payments') && extras?.payments?.movements.length) {
      // élèves connus : ceux importés et ceux créés dans l'ENT (fiche ajoutée, même parti depuis : ses paiements comptent)
      const known = [...data.students, ...(current?.profiles ?? []).filter((x) => !x.deleted)];
      const inList = new Set(known.map((x) => fold(`${x.lastName} ${x.firstName}`)));
      const mats = new Set(known.map((x) => String(x.number ?? x.id ?? '').trim().toUpperCase()).filter(Boolean));
      // nom presque identique à un seul élève (« RAKOTO Hery » / « RAKOTO Hery Lala ») : rattaché, comme pour EduFinance
      const near = matcher(known); const full = (x) => fold(`${x.lastName} ${x.firstName}`);
      const rename = {}; Object.keys(extras.payments.paid).filter((k) => !k.startsWith('#') && !inList.has(k)).forEach((k) => { const r = near(k).student; if (r) rename[k] = full(r); });
      unknown.forEach((u) => { if (chosen(u)) rename[u.name] = chosen(u); });
      extras.payments.movements.forEach((m) => { if (rename[m.student]) m.student = rename[m.student]; });
      Object.entries(rename).forEach(([k, to]) => { extras.payments.paid[to] = [...new Set([...(extras.payments.paid[to] ?? []), ...extras.payments.paid[k]])]; delete extras.payments.paid[k]; });
      const kept = extras.payments.movements.filter((m) => inList.has(m.student) || (m.mat && mats.has(m.mat)));
      const paid = Object.fromEntries(Object.entries(extras.payments.paid).filter(([k]) => (k.startsWith('#') ? mats.has(k.slice(1)) : inList.has(k))));
      // les paiements s'ajoutent à ceux déjà repris (EduFinance, onglet 7, caisse) : un paiement déjà présent
      // (même n° de reçu, ou même élève, même date, même montant) n'est pas compté deux fois
      const prev = current?.payments;
      const merged = { ...(prev?.paid ?? {}) };
      Object.entries(paid).forEach(([k, v]) => { merged[k] = [...new Set([...(merged[k] ?? []), ...v])]; });
      const old = prev?.movements ?? [];
      const { kept: single, twins } = withoutTwins(kept);
      const fresh = single.filter((m) => !old.some((o) => sameOperation(o, m)));
      data.payments = { ...prev, paid: merged, movements: uniqueIds([...old, ...fresh].sort((a, b) => a.date.localeCompare(b.date))) };
      const total = fresh.reduce((s, m) => s + m.amount, 0);
      payNote = ` Paiements ajoutés : ${fresh.length}${single.length > fresh.length ? ` (${single.length - fresh.length} déjà présents, ignorés)` : ''}${twins.length ? ` (${twins.length} ligne(s) en double dans le fichier, non reprises)` : ''} (${new Intl.NumberFormat('fr-FR').format(total)} Ar), marqués réglés sur les comptes des élèves.${extras.payments.errors.length ? ` ${extras.payments.errors.length} ligne(s) à corriger, non reprises.` : ''}${kept.length < extras.payments.movements.length ? ` ${extras.payments.movements.length - kept.length} paiement(s) d'élèves absents de la liste, non repris.` : ''}`;
    }
    // Premier vrai import : ce qui a été saisi pendant la démonstration (absences, punitions, caisse, tâches…) est effacé
    if (!current?.students?.length && data.students.length) resetDemoState();
    const where = saveImport(data);
    if (use('expenses') && extras?.cashMoves?.length) {
      // versements en banque, remises à la Direction, virements : mouvements de caisse (ajoutés à la reprise précédente, sans doublon)
      const imp = loadImport();
      saveImport({ ...imp, payments: { ...imp.payments, paid: imp.payments?.paid ?? {}, movements: [...(imp.payments?.movements ?? []).filter((m) => !/^(tpl|edu)-/.test(String(m.id)) || !extras.cashMoves.some((f) => sameOperation(m, f))), ...keepEdits(extras.cashMoves, imp.payments?.movements ?? [])].sort((a, b) => a.date.localeCompare(b.date)) } });
      payNote += ` Sorties d'espèces reprises (versements, remises, virements) : ${extras.cashMoves.length} (${new Intl.NumberFormat('fr-FR').format(extras.cashMoves.reduce((s, x) => s + x.amount, 0))} Ar).`;
    }
    if (use('expenses') && extras?.expenses?.length) {
      writeStored('ent-s-depenses', [...(readStored('ent-s-depenses') ?? []).filter((x) => !x.imported || ![...extras.expenses, ...(extras.cashMoves ?? [])].some((f) => sameOperation(x, f))), ...keepEdits(extras.expenses, readStored('ent-s-depenses') ?? [])]);
      payNote += ` Dépenses reprises : ${extras.expenses.length} (${new Intl.NumberFormat('fr-FR').format(extras.expenses.reduce((s, x) => s + x.amount, 0))} Ar).${extras.expenseErrors.length ? ` ${extras.expenseErrors.length} ligne(s) de dépenses à corriger, non reprises.` : ''}`;
    }
    setCurrent(loadImport());
    let more = '';
    if (use('official') && extras && Object.keys(extras.official).length) {
      // notes rangées sous le nom de l'élève tel qu'il apparaît dans l'ENT (« NOM Prénom »)
      const nameOf = Object.fromEntries(data.students.map((x) => [`${x.lastName} ${x.firstName}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(), `${x.lastName} ${x.firstName}`]));
      const m = loadMockExams();
      saveMockExams({ ...m, official: { ...m.official, ...Object.fromEntries(Object.entries(extras.official).map(([k, v]) => [nameOf[k] ?? k, v])) } });
      more += ` Notes officielles de 1re : ${Object.keys(extras.official).length} élèves.`;
    }
    if (use('inventory') && extras?.inventory.length) { saveInventory(extras.inventory); more += ` Inventaire : ${extras.inventory.length} articles.`; }
    more += payNote;
    if (newTimetable) more += ` Emploi du temps : ${extras.timetable.slots.length} cours.`;
    else if (extras?.timetable?.slots.length) more += role === 'DIRECTION' ? ' Emploi du temps gardé tel quel.' : ' Emploi du temps non remplacé : seule la Direction peut le faire.';
    // fichier de caisse seule : on ne parle ni d'élèves ni de professeurs (ils n'ont pas bougé)
    const noNum = analysis && use('students') ? analysis.students.filter((x) => !x.student.number).length : 0;
    const notTaken = analysis && !use('students') ? (studentsLocked ? 'liste des élèves verrouillée' : 'case « Élèves » décochée') : '';
    const head = notTaken ? `Élèves du fichier NON repris (${notTaken}) : ${data.students.length} élève${data.students.length > 1 ? 's' : ''} dans l'ENT, comme avant. ${use('staff') && assignments ? `${teacherCount(data.assignments)} professeurs importés.` : ''}`
      : analysis || assignments ? `${data.students.length} élèves et ${teacherCount(data.assignments)} professeurs importés.${noNum ? ` Matricule ajouté automatiquement aux élèves qui n'en avaient pas (dans l'ordre d'inscription du fichier : ${activeSite() === 'TANA' ? 'TNR' : 'TMV'}26-001, 002…).` : ''}` : 'Élèves et professeurs inchangés.';
    setDone(analysis || assignments ? `${head}${more} Les données fictives ont disparu de tous les écrans : seuls vos élèves et vos professeurs apparaissent, et le reste (absences, punitions, caisse, annonces, tâches…) part de zéro.` : `${head}${more}`);
    // enregistré dans le navigateur : on recharge pour que tous les écrans (dates, listes) repartent des vraies données
    if (where === 'LOCAL') {
      try { sessionStorage.setItem('ent-flash', JSON.stringify({ screen: 'import', text: analysis || assignments ? `${head}${more} Les exemples fictifs ont disparu ; la date du jour est maintenant la vraie date.` : `${head}${more}` })); } catch { /* indisponible */ }
      window.location.reload();
      return;
    }
    setStorage(where);
  };
  const exportToComplete = () => {
    const cell = csvCell;
    const lines = [['N°', 'Classe', 'Nom', 'Prénom', 'À compléter ou corriger'],
      ...analysis.students.filter((s) => s.issues.length).map((s) => [s.student.number, s.student.cls, s.student.lastName, s.student.firstName, s.issues.map((i) => i.text).join(' · ')])];
    saveFile('eleves-a-completer.csv', `﻿${lines.map((l) => l.map((v) => cell(String(v ?? ''))).join(';')).join('\r\n')}\r\n`);
  };

  // En ligne, une fois l'école en place : la sauvegarde d'abord ; l'import ne sert plus qu'en début d'année
  // (nouvelle liste d'élèves, nouvel emploi du temps) ou pour reprendre un fichier complété — Direction seule.
  if (ONLINE && current?.students?.length && !showImport) return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-semibold text-navy-500">Données de l'école · année 2026-2027</p>
        <h1 className="text-2xl font-semibold text-navy-900">Sauvegarder</h1>
        <p className="text-sm text-slate-600">Les données sont partagées en ligne entre la Direction, le secrétariat et la vie scolaire, et enregistrées sur le serveur de l'école. Une sauvegarde mensuelle reste conseillée.</p>
      </div>
      {done && <p className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800">{done}</p>}
      <BackupCard role={role} />
      {role === 'DIRECTION' && (
        <Card title="Importer un fichier" subtitle="Début d'année, nouvelle liste d'élèves, nouvel emploi du temps, reprise de paiements ou de dépenses">
          <p className="text-sm text-slate-600">{currentStudents().length} élèves · {teacherCount(current.assignments)} professeurs (importés le {new Date(current.importedAt).toLocaleDateString('fr-FR')}). Un réimport met à jour les élèves (même matricule), en ajoute, n'en efface aucun.</p>
          <Button variant="secondary" className="mt-3" onClick={() => setShowImport(true)}>Importer un fichier (modèle Excel ou EduFinance)…</Button>
        </Card>
      )}
    </div>
  );
  return (
    <div className="space-y-5">
      {ONLINE && current?.students?.length > 0 && <Button variant="ghost" onClick={() => setShowImport(false)}>‹ Retour à la sauvegarde</Button>}
      <div>
        <p className="text-sm font-semibold text-navy-500">Reprise des données existantes · année 2026-2027</p>
        <h1 className="text-2xl font-semibold text-navy-900">{ONLINE && current?.students?.length ? 'Importer un fichier' : 'Importer et sauvegarder'}</h1>
        <p className="text-sm text-slate-600">Un seul fichier : le modèle Excel de l'école. Remplissez les onglets que vous avez ; un onglet vide est simplement ignoré. Réimporter plus tard un fichier complété ne double rien : les élèves déjà présents sont mis à jour, les nouveaux sont ajoutés, aucun n'est effacé.</p>
      </div>
      <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
        {ONLINE ? <>Confidentialité : les données importées sont partagées sur le serveur de l'école avec <strong>la Direction, le secrétariat et la vie scolaire</strong> (les paiements : Direction et secrétariat seulement). Les professeurs ne reçoivent que <strong>le nom, la classe et les spécialités</strong> de leurs élèves (« Envoyer les classes aux professeurs »). Rien n'est public.</>
          : <>Confidentialité : le fichier importé reste <strong>dans ce navigateur</strong> (cet ordinateur). Il n'est ni publié ni visible par d'autres.</>}
      </p>

      {current && (
        <Card title="Données actuellement importées" subtitle={`Le ${new Date(current.importedAt).toLocaleString('fr-FR')}`}
          action={!ONLINE && <Button variant="secondary" className="!py-1 text-xs" onClick={async () => { if (!(await askConfirm('Effacer les données importées et ce qui a été saisi depuis, puis revenir aux exemples fictifs ?'))) return; clearImport(); resetDemoState(); window.location.reload(); }}>Effacer et revenir aux données fictives</Button>}>
          <p className="text-sm text-slate-700">{currentStudents().length} élèves · {teacherCount(current.assignments)} professeurs</p>
        </Card>
      )}
      {!current && (
        <p className="rounded-2xl bg-sky-50 p-3 text-sm text-sky-900">
          Pour l'instant, l'application montre des <strong>exemples fictifs</strong>. Dès que vous importez votre fichier, ils disparaissent tous :
          vos élèves et vos professeurs les remplacent, et absences, punitions, caisse, annonces ou tâches partent de zéro. Rien d'autre à faire.
        </p>
      )}
      {done && <p className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800">{done}</p>}
      {storage === 'MEMORY' && (
        <p role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <strong>Ce navigateur n'enregistre pas les données</strong> (aperçu intégré, navigation privée ou mémoire pleine) : l'essai fonctionne maintenant, mais tout disparaîtra si la page est rechargée. Pour garder les données, ouvrez l'application installable dans une fenêtre normale de Chrome ou d'Edge.
        </p>
      )}
      <TemplateZone onBook={onBook} onEdu={(book) => { setEdu(readEduFinance(book, current?.students ?? [])); setDone(null); }} extras={extras} />
      {edu && <EduFinanceCard edu={edu} hasStudents={Boolean(current?.students?.length)} onApply={applyEdu} onCancel={() => setEdu(null)} />}

      {assignments && (
        <Card title={`Professeurs et enseignements (${teacherCount(assignments)})`} subtitle="Lus dans l'onglet « 3 Personnel » du modèle : un professeur peut avoir plusieurs lignes, une par matière">
          <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 text-sm">
            {byTeacher(assignments).map((t) => <li key={t.name} className="px-3 py-1.5"><span className="font-medium">{t.name}</span>{t.lines.map((a, i) => <span key={i} className="block text-xs text-slate-600">{a.subjects.join(', ')} : <span className="text-slate-500">{a.classes.join(' · ')}</span></span>)}</li>)}
          </ul>
        </Card>
      )}

      {analysis && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Élèves reconnus" value={analysis.students.length} hint={`${Object.keys(analysis.byClass).length} classes`} tone="green" />
            <Stat label="Lignes avec erreur" value={count('error')} hint="à corriger avant import" tone="red" />
            <Stat label="Lignes ignorées" value={analysis.ignored.length} hint={analysis.ignored.map((i) => i.number).join(', ') || 'aucune'} />
            <Stat label="Numéros sautés" value={analysis.gaps.length} hint={analysis.gaps.length ? `${analysis.gaps.join(', ')} — départs ou inscrits jamais venus` : 'aucun'} />
          </div>
          <Card title="Contrôle avant import" subtitle="Rien n'est bloquant sauf les erreurs ; les manques se complètent ensuite dans les fiches élèves"
            action={<Button variant="secondary" className="!py-1 text-xs" onClick={exportToComplete}>Exporter la liste à compléter (Excel)</Button>}>
            {analysis.students.some((s) => /^(1re|Terminale) Générale$/.test(s.student.cls) && !s.student.specialties?.length) && <p className="mb-3 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">Spécialités : ajoutez une colonne « Spécialités » (ex. Maths, PC) pour les élèves de 1re et Terminale générales, ou choisissez-les après l'import dans Pédagogie → Bulletins.</p>}
            {!analysis.students.some((s) => s.student.enteredOn) && <p className="mb-3 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">Ancienneté : ajoutez une colonne « Entrée » (année d'entrée, ex. 2024) ou « Ancienneté » (ex. 2 ans, nouveau) pour distinguer nouveaux et anciens élèves (inscription ou réinscription). Elle peut aussi se saisir ensuite dans chaque fiche.</p>}
            {analysis.nationalityIsExtra && <p className="mb-3 rounded-lg bg-navy-50 p-2.5 text-xs text-navy-900">Colonne « Nationalité (en +) » : chaque élève est malgache, la colonne indique une nationalité en plus (ex. malgache et française). Une case vide = malgache seulement.</p>}
            <div className="flex flex-wrap gap-2">
              {ORDER.filter((c) => analysis.byClass[c]).map((c) => <Badge key={c} tone="navy">{c} : {analysis.byClass[c]}</Badge>)}
              {Object.keys(analysis.byClass).filter((c) => !ORDER.includes(c)).map((c) => <Badge key={c} tone="red">Classe inconnue « {c} » : {analysis.byClass[c]}</Badge>)}
            </div>
            <ul className="mt-3 space-y-1 text-sm">
              {issueTypes.map(([t, n]) => <li key={t} className="flex justify-between gap-3 rounded-lg bg-slate-50 px-3 py-1.5"><span>{t}</span><span className="tabular-nums text-slate-500">{n}</span></li>)}
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500">Afficher :</span>
              {[['issues', 'à vérifier'], ['errors', 'erreurs seulement'], ['all', 'tous']].map(([k, l]) => (
                <button key={k} onClick={() => setFilter(k)} className={`rounded-full px-3 py-1 ${filter === k ? 'bg-navy-500 text-white' : 'bg-slate-100 text-slate-600'}`}>{l}</button>
              ))}
            </div>
            <div className="-mx-5 mt-3 max-h-[480px] overflow-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead className="sticky top-0 bg-white"><tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="px-5 py-2">N°</th><th className="px-2">Élève</th><th className="px-2">Classe</th><th className="px-2">Né.e le</th>
                  <th className="px-2">Nationalité</th><th className="px-2">Contact</th><th className="px-5">À vérifier</th>
                </tr></thead>
                <tbody>
                  {shown.map(({ student: s, issues, line }) => (
                    <tr key={line} className="border-b border-slate-100 align-top">
                      <td className="px-5 py-2 text-xs tabular-nums text-slate-500">{s.number}</td>
                      <td className="px-2 py-2 font-medium">{s.lastName} {s.firstName}</td>
                      <td className="px-2 py-2">{s.cls}</td>
                      <td className="px-2 py-2 tabular-nums">{fmt(s.birthDate)}</td>
                      <td className="px-2 py-2">{s.nationalities.join(', ') || '—'}</td>
                      <td className="px-2 py-2 text-xs text-slate-600">{s.email}{s.phones.length ? <span className="block">{s.phones.join(' / ')}</span> : null}</td>
                      <td className="px-5 py-2 text-xs">
                        {issues.filter((i) => filter === 'all' || !i.text.startsWith('Aucun responsable')).map((i) => (
                          <span key={i.text} className={`block ${i.level === 'error' ? 'text-red-700' : 'text-amber-700'}`}>· {i.text}</span>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {!analysis && !assignments && !extras && <p className="text-sm text-slate-600">Choisissez le fichier Excel rempli : les élèves et les professeurs s'affichent ici pour vérification avant l'import.</p>}
      {studentsLocked && analysis && (
        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">
          <p><strong>La liste des élèves est verrouillée</strong> : les {analysis.students.length} élèves du fichier ne seront pas repris ({current.students.length} élève{current.students.length > 1 ? 's' : ''} dans l'ENT aujourd'hui).</p>
          {role === 'DIRECTION' ? <Button className="mt-2" onClick={unlock}>Déverrouiller la liste pour importer</Button> : <p className="mt-1">Demandez à la Direction de la déverrouiller (Élèves › Liste et fiches).</p>}
        </div>
      )}
      {/* un fichier qui ne contient que la caisse (paiements, dépenses) s'importe aussi : élèves et professeurs restent tels quels */}
      {(analysis || assignments || extras?.timetable?.slots.length > 0 || extras?.payments?.movements.length > 0 || extras?.expenses?.length > 0 || extras?.cashMoves?.length > 0
        || Object.keys(extras?.official ?? {}).length > 0 || extras?.inventory?.length > 0) && (
        <div className="flex flex-wrap items-center gap-3">
          {(() => {
            const parts = [['students', analysis && (studentsLocked ? `Élèves : liste verrouillée, non reprise (${current.students.length} dans l'ENT, ${analysis.students.length} dans le fichier)` : `Élèves (${analysis.students.length}) : mis à jour par matricule, aucun effacé`)],
              ['staff', assignments && `Personnel et classes des professeurs (${teacherCount(assignments)}) : remplace la répartition actuelle`],
              ['payments', extras?.payments?.movements.length && `Paiements (${extras.payments.movements.length}) : ajoutés à ceux déjà repris, sans doublon`],
              ['expenses', (extras?.expenses?.length || extras?.cashMoves?.length) && `Sorties et dépenses (${(extras.expenses?.length ?? 0) + (extras.cashMoves?.length ?? 0)}) : ajoutées aux précédentes, sans doublon`],
              ['official', Object.keys(extras?.official ?? {}).length && `Notes officielles de 1re (${Object.keys(extras.official).length} élèves) : remplacent celles saisies`],
              ['inventory', extras?.inventory?.length && `Inventaire (${extras.inventory.length} articles) : remplace l'inventaire actuel`]].filter(([, l]) => l);
            return parts.length > 1 || current?.students?.length ? (
              <fieldset className="basis-full rounded-xl bg-white p-3 text-sm shadow-soft">
                <legend className="px-1 text-xs font-semibold text-slate-600">Onglets à reprendre{current?.students?.length ? ' (décochés : rien ne change dans l\'ENT)' : ''}</legend>
                {parts.map(([k, l]) => (
                  <label key={k} className="flex items-start gap-2 py-0.5"><input type="checkbox" className="mt-1" checked={use(k)} onChange={() => { const n = new Set(skip); if (n.has(k)) n.delete(k); else n.add(k); setSkip(n); }} />{l}</label>
                ))}
              </fieldset>
            ) : null;
          })()}
          {use('payments') && unknown.length > 0 && (
            <div className="basis-full rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
              <p className="font-semibold">{unknown.length} nom{unknown.length > 1 ? 's' : ''} écrit{unknown.length > 1 ? 's' : ''} autrement que dans l'ENT : vérifiez l'élève proposé, ou choisissez-le</p>
              <ul className="mt-2 space-y-2">{unknown.map((u) => (
                <li key={u.name} className="grid items-center gap-1 sm:grid-cols-2">
                  <span>{u.name} <span className="text-xs">· {u.n} paiement{u.n > 1 ? 's' : ''} · {new Intl.NumberFormat('fr-FR').format(u.total)} Ar</span></span>
                  <select aria-label={`Élève pour ${u.name}`} value={chosen(u)} onChange={(e) => setAttach({ ...attach, [u.name]: e.target.value })} className={`w-full rounded-lg border px-2 py-1 ${chosen(u) ? 'border-slate-300' : 'border-red-500'}`}>
                    <option value="">— À choisir (sinon non repris) —</option>{u.sorted.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </li>))}</ul>
            </div>
          )}
          <Button onClick={doImport} disabled={![analysis && use('students'), assignments && use('staff'), extras?.timetable?.slots.length, extras?.payments?.movements.length && use('payments'), (extras?.expenses?.length || extras?.cashMoves?.length) && use('expenses'), Object.keys(extras?.official ?? {}).length && use('official'), extras?.inventory?.length && use('inventory')].some(Boolean)}>
            Importer {[analysis && use('students') && `${analysis.students.length} élèves`, assignments && use('staff') && `${teacherCount(assignments)} professeurs`, extras?.timetable?.slots.length && `l'emploi du temps (${extras.timetable.slots.length} cours)`,
              use('payments') && extras?.payments?.movements.length && `${extras.payments.movements.length} paiements`, use('expenses') && (extras?.expenses?.length || extras?.cashMoves?.length) && `${(extras.expenses?.length ?? 0) + (extras.cashMoves?.length ?? 0)} sorties`,
              use('official') && Object.keys(extras?.official ?? {}).length && `les notes de 1re (${Object.keys(extras.official).length} élèves)`, use('inventory') && extras?.inventory?.length && `l'inventaire (${extras.inventory.length})`].filter(Boolean).join(', ')}
          </Button>
          {!analysis && !assignments && <p className="basis-full text-xs text-slate-600">Les élèves, les professeurs et leurs classes ne changent pas : ce fichier n'en contient pas.</p>}
          {analysis?.students.some((x) => x.student.suggestedNumber) && (
            <label className="flex items-center gap-1.5 text-xs text-slate-700"><input type="checkbox" checked={renumber} onChange={(e) => setRenumber(e.target.checked)} />
              Attribuer les n° proposés aux doublons ({analysis.students.filter((x) => x.student.suggestedNumber).map((x) => `${x.student.lastName} → ${x.student.suggestedNumber}`).join(', ')})</label>
          )}
          {count('error') > 0 && <p className="basis-full text-xs text-red-700">{count('error')} ligne(s) avec erreur seront importées telles quelles : corrigez-les ensuite dans les fiches élèves.</p>}
        </div>
      )}

      {/* en ligne, la sauvegarde a sa propre page (« Sauvegarder ») : pas deux fois */}
      {!(ONLINE && current?.students?.length) && <BackupCard role={role} />}
    </div>
  );
}
