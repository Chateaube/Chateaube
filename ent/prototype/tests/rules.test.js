import { test } from 'node:test';
import { buildXlsx } from '../src/xlsx.js';
import assert from 'node:assert/strict';
import { normalizeGrade } from '../src/rules/gradeInput.js';
import { checkAppreciation, autoFix, decisionText } from '../src/rules/appreciation.js';
import { validateSlot, findConflicts, suggestAlternatives } from '../src/rules/booking.js';
import { splitExamFee, dunningStages } from '../src/rules/finance.js';
import { dayStatus, dunningSchedule, stageOn, pausesBetween, planMonths, madagascarHolidays, easterSunday, addMonths } from '../src/rules/calendar.js';
import { DEFAULT_SETTINGS } from '../src/data/settings.js';
import { generateDraft } from '../src/rules/assistant.js';

const rules = (r) => r.errors.map((e) => e.rule);

// --- Saisie des notes --------------------------------------------------------
test('lettre o / O à la place du 0 → suggestion', () => {
  for (const [raw, expected] of [['1O', '10'], ['o', '0'], ['O8', '8'], ['1o,5', '10,5'], ['l2', '12']]) {
    const r = normalizeGrade(raw);
    assert.equal(r.state, 'suggest', raw);
    assert.equal(r.suggestion, expected, raw);
  }
});

test('point décimal → virgule, note valide', () => {
  const r = normalizeGrade('12.5');
  assert.equal(r.state, 'valid');
  assert.equal(r.value, 12.5);
  assert.equal(r.display, '12,5');
  assert.equal(r.messages[0].level, 'info');
});

test('virgule oubliée et dépassement du barème', () => {
  assert.equal(normalizeGrade('125').suggestion, '12,5');
  assert.equal(normalizeGrade('21').state, 'error');
  assert.equal(normalizeGrade('8', { max: 10 }).state, 'valid');
  assert.equal(normalizeGrade('12', { max: 10 }).state, 'error');
});

test('codes spéciaux et saisies invalides', () => {
  assert.equal(normalizeGrade('abs').status, 'ABSENT');
  assert.equal(normalizeGrade('Disp').status, 'DISPENSE');
  assert.equal(normalizeGrade('').state, 'empty');
  assert.equal(normalizeGrade('douze').state, 'error');
  assert.equal(normalizeGrade('12,5,3').state, 'error');
});

// --- Appréciations -----------------------------------------------------------
const GOOD = 'Aina fournit un travail sérieux et régulier. Il convient de poursuivre ainsi au prochain trimestre.';

test('appréciation conforme', () => {
  const r = checkAppreciation(GOOD);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.stats.complete, 2);
});

test('au moins deux phrases complètes', () => {
  assert.deepEqual(rules(checkAppreciation('Bon trimestre.')), ['MIN_SENTENCES']);
  assert.deepEqual(rules(checkAppreciation('Bien. Continuez.')), ['MIN_SENTENCES']); // phrases trop courtes
});

test('tutoiement détecté, sans faux positifs sur les mots accentués', () => {
  assert.ok(rules(checkAppreciation('Tu es sérieux en classe. Tu dois continuer ainsi.')).includes('TUTOIEMENT'));
  assert.ok(rules(checkAppreciation('Les efforts sont réels en classe. Il faut que t\'apprennes tes leçons.')).includes('TUTOIEMENT'));
  assert.ok(rules(checkAppreciation('Les résultats sont bons cette fois. Garde ton sérieux toute l\'année.')).includes('TUTOIEMENT'));
  // « exprimées », « été », « étoile », « le ton de ses écrits » ne sont PAS du tutoiement
  const ok = checkAppreciation('Les idées exprimées ont été pertinentes ce trimestre. Le ton de ses écrits est juste et nuancé.');
  assert.equal(ok.ok, true, JSON.stringify(ok.errors));
});

test('impératif de 2e personne → avertissement', () => {
  const r = checkAppreciation('Les résultats sont solides en classe. Continue ainsi jusqu\'à la fin.');
  assert.ok(r.warnings.some((w) => w.rule === 'TUTOIEMENT'));
});

test('formules décourageantes', () => {
  const r = checkAppreciation('Les résultats sont fragiles en classe. Il devra faire ses preuves au prochain trimestre.');
  assert.deepEqual(rules(r), ['DECOURAGEANT']); // signalé une seule fois malgré deux motifs
  assert.ok(rules(checkAppreciation('Un travail médiocre ce trimestre. Les leçons ne sont pas apprises.')).includes('DECOURAGEANT'));
  assert.ok(checkAppreciation('Les notes sont en baisse ce trimestre. Elle peut mieux faire en classe.').warnings.length > 0);
});

test('formulation inclusive officielle des décisions', () => {
  for (const bad of ['Admis en classe de 1re', 'Admise en classe de 1re', 'Admis(e) en classe de 1re', 'Retenue en classe de 2de']) {
    const r = checkAppreciation(`Le trimestre est réussi dans l'ensemble. ${bad}.`);
    assert.deepEqual(rules(r), ['INCLUSIF'], bad);
  }
  assert.equal(checkAppreciation('Le trimestre est réussi dans l\'ensemble. Admis.e en classe de 1re.').ok, true);
  assert.equal(autoFix('admise en classe de Terminale'), 'Admis.e en classe de Terminale.');
  assert.equal(decisionText('RETENU', '3e'), 'Retenu.e en classe de 3e');
});

test('parcours d\'ouverture : pas de note chiffrée', () => {
  const r = checkAppreciation('Très bonne implication dans les ateliers. Travail noté 15/20 sur le projet.', { mode: 'APPRECIATION_SEULE' });
  assert.ok(rules(r).includes('SANS_NOTE'));
});

test('les brouillons de l\'assistant sont toujours conformes', () => {
  for (let seed = 0; seed < 4; seed++) {
    for (const average of [6, 11, 16]) {
      for (const trend of ['hausse', 'stable', 'baisse']) {
        const t = generateDraft({ firstName: 'Fanja', subject: 'Mathématiques', average, trend, seed });
        assert.equal(checkAppreciation(t).ok, true, t);
      }
    }
  }
  for (const strand of ['NUMERIQUE', 'ORIENTATION', 'ART']) {
    const t = generateDraft({ firstName: 'Fanja', subject: 'Parcours', mode: 'APPRECIATION_SEULE', strand });
    assert.equal(checkAppreciation(t, { mode: 'APPRECIATION_SEULE' }).ok, true, t);
  }
});

// --- Réservations ------------------------------------------------------------
const resources = [
  { id: 'vp1', type: 'VIDEOPROJECTEUR', siteId: 'TMV' },
  { id: 'vp2', type: 'VIDEOPROJECTEUR', siteId: 'TMV' },
  { id: 'vp3', type: 'VIDEOPROJECTEUR', siteId: 'TANA' },
];
const bookings = [
  { resourceId: 'vp1', date: '2026-10-14', start: '10:00', end: '11:00' },
  { resourceId: 'vp2', date: '2026-10-14', start: '10:30', end: '11:30', status: 'ANNULEE' },
];

test('horaires : mercredi fermeture à 12h, week-end fermé', () => {
  assert.equal(validateSlot({ date: '2026-10-14', start: '11:00', end: '12:00' }).ok, true); // mercredi
  assert.equal(validateSlot({ date: '2026-10-14', start: '11:30', end: '12:30' }).ok, false);
  assert.equal(validateSlot({ date: '2026-10-15', start: '15:00', end: '17:00' }).ok, true); // jeudi
  assert.equal(validateSlot({ date: '2026-10-17', start: '08:00', end: '09:00' }).ok, false); // samedi
  assert.equal(validateSlot({ date: '2026-10-15', start: '09:00', end: '10:00' }).notes.length, 1); // récré
});

test('conflits : chevauchement détecté, contigu et annulé ignorés', () => {
  assert.equal(findConflicts(bookings, { resourceId: 'vp1', date: '2026-10-14', start: '10:30', end: '11:30' }).length, 1);
  assert.equal(findConflicts(bookings, { resourceId: 'vp1', date: '2026-10-14', start: '11:00', end: '12:00' }).length, 0);
  assert.equal(findConflicts(bookings, { resourceId: 'vp2', date: '2026-10-14', start: '10:30', end: '11:30' }).length, 0);
});

test('alternatives : même site uniquement, créneaux libres', () => {
  const alt = suggestAlternatives(resources, bookings, { resourceId: 'vp1', date: '2026-10-14', start: '10:00', end: '11:00' });
  assert.deepEqual(alt.sameTime.map((r) => r.id), ['vp2']);
  assert.ok(alt.sameResource.length > 0);
  assert.ok(alt.sameResource.every((s) => findConflicts(bookings, { resourceId: 'vp1', date: '2026-10-14', ...s }).length === 0));
});

// --- Finances ----------------------------------------------------------------
const S = DEFAULT_SETTINGS;
const withDunning = (patch) => ({ ...S, dunning: { ...S.dunning, mode: 'JOURS', ...patch } });
const SJ = withDunning({}); // ancienne règle en jours comptés (gardée pour le dernier mois)
// Politique précédente (J+5 / J+10 / J+25 depuis l'échéance) : mêmes cas que db/tests.sql T9-T11
const OLD = withDunning({ relanceAfter: 5, warningAfter: 10, suspensionAfter: 25, countFrom: 'ECHEANCE', lastMonth: { enabled: false } });
const withOld = (patch) => ({ ...OLD, dunning: { ...OLD.dunning, ...patch } });

test('jours comptés : week-end, férié, vacances, octobre gelé', () => {
  assert.equal(dayStatus('2026-11-12', S).counted, true);           // jeudi ordinaire
  assert.equal(dayStatus('2026-11-14', S).kind, 'WEEKEND');         // samedi
  assert.equal(dayStatus('2027-03-08', S).kind, 'FERIE');
  assert.equal(dayStatus('2026-12-25', S).kind, 'VACANCES');        // Noël pendant les vacances
  assert.equal(dayStatus('2026-10-13', S).kind, 'GEL');             // octobre
  assert.equal(dayStatus('2027-01-12', S).counted, true);           // janvier relancé désormais
});

// Mêmes cas que db/tests.sql (T9, T10) : l'interface et la base calculent les mêmes dates
test('échéance du 5 décembre : les vacances de Noël suspendent le décompte', () => {
  const sch = dunningSchedule('2026-12-05', OLD);
  assert.deepEqual(sch, { due: '2026-12-05', relance: '2026-12-11', warning: '2026-12-18', suspension: '2027-01-22' });
  assert.deepEqual(pausesBetween(sch.due, sch.suspension, OLD).map((p) => p.kind), ['VACANCES']);
});

test('échéance de septembre et d\'octobre : octobre gelé', () => {
  const sept = dunningSchedule('2026-09-05', OLD);
  assert.equal(sept.relance, '2026-09-11');
  assert.equal(sept.suspension, '2026-11-10');
  const oct = dunningSchedule('2026-10-05', OLD);
  assert.equal(oct.relance, '2026-11-06');
  assert.equal(oct.suspension, '2026-12-04');
});

test('paramètres : décompte depuis l\'étape précédente, samedi compté', () => {
  assert.deepEqual(dunningSchedule('2026-12-05', withOld({ countFrom: 'ETAPE_PRECEDENTE' })),
    { due: '2026-12-05', relance: '2026-12-11', warning: '2027-01-08', suspension: '2027-02-12' });
  assert.equal(dunningSchedule('2026-11-05', OLD).relance, '2026-11-12');
  assert.equal(dunningSchedule('2026-11-05', withOld({ countedWeekdays: [1, 2, 3, 4, 5, 6] })).relance, '2026-11-11');
});

test('étape d\'un dossier à une date donnée', () => {
  const sch = dunningSchedule('2026-12-05', OLD);
  assert.equal(stageOn('2026-12-08', sch, OLD), 'DANS_LES_DELAIS');
  assert.equal(stageOn('2026-12-11', sch, OLD), 'RELANCE');
  assert.equal(stageOn('2027-01-05', sch, OLD), 'AVERTISSEMENT');
  assert.equal(stageOn('2027-01-22', sch, OLD), 'A_VALIDER');
  assert.equal(stageOn('2027-01-22', sch, withOld({ suspensionRequiresDirection: false })), 'MISE_A_PIED');
  assert.match(dunningStages(OLD)[2].delay, /25 jours comptés après l'échéance — validation Direction/);
});

test('jours fériés de Madagascar générés automatiquement', () => {
  assert.equal(easterSunday(2027), '2027-03-28');
  const h = madagascarHolidays(2026);
  assert.ok(h.some((d) => d.start === '2027-05-06' && d.label === 'Ascension'));
  assert.ok(h.some((d) => d.start === '2027-03-29' && d.label.includes('Lundi de Pâques'))); // fusionné avec le 29 mars
  assert.equal(new Set(h.map((d) => d.start)).size, h.length);
});

test('droits d\'examen : 40 000 Ar conservés', () => {
  assert.deepEqual(splitExamFee(600_000), { retained: 40_000, toRemit: 560_000 });
  assert.deepEqual(splitExamFee(30_000), { retained: 30_000, toRemit: 0 });
});

test('plans de frais de scolarité Tamatave : 9 mois pour 1re/Tle, 10 mois sinon', () => {
  const [college, , premiere, terminale] = S.tuition.plans;
  assert.equal(planMonths(premiere).length, 9);
  assert.equal(planMonths(terminale).at(-1), 5);
  assert.equal(planMonths(college).length, 10);
});

// --- Comptabilité -------------------------------------------------------------
import { accountStatement, annualCost, cashBalance } from '../src/rules/accounting.js';
import { FAMILIES, CLASS_FEES, CASH_MOVEMENTS, CASH_OPENING, CASH_HISTORY, CASH_YEAR_OPENING } from '../src/data/accounting.js';

test('état de compte : soldes séparés par journal', () => {
  const { byJournal, totals, rows } = accountStatement(FAMILIES[0].lines);
  assert.equal(byJournal.ECOLAGE.balance, 760_000);          // frais de scolarité d'octobre impayé
  assert.equal(byJournal.FRAIS_ANNEXES.balance, 30_000);     // natation
  assert.equal(byJournal.DROITS_EXAMEN.balance, 0);
  assert.equal(totals.balance, 790_000);
  assert.equal(rows.find((r) => r.label.startsWith('Frais de scolarité octobre — Toky')).journalBalance, 760_000);
  assert.ok(rows.every((r) => r.journalBalance >= 0), 'aucun solde de journal négatif dans la démo');
  assert.ok(rows.every((r, i) => i === 0 || rows[i - 1].date <= r.date));
});

test('coût annuel : 9 mois de frais de scolarité pour la Terminale, 10 pour la 6e', () => {
  const plans = DEFAULT_SETTINGS.tuition.plans;
  const tle = CLASS_FEES.find((r) => r.cls === 'Terminale STMG');
  assert.equal(annualCost(tle, plans), 750_000 + 700_000 * 9 + 120_000); // grille 2026-2027 (location : lot de manuels à définir)
  const six = CLASS_FEES.find((r) => r.cls === '6e');
  assert.equal(annualCost(six, plans, { newStudent: true }), 600_000 + 370_000 * 10 + 100_000);
});

test('caisse : entrées et sorties par journal', () => {
  const b = cashBalance({ ECOLAGE: 250_000, FRAIS_ANNEXES: 40_000, DROITS_EXAMEN: 0 }, CASH_MOVEMENTS);
  assert.equal(b.ECOLAGE, 250_000 + 420_000 - 85_000 - 400_000);
  assert.equal(b.DROITS_EXAMEN, 950_000);
  assert.equal(b.FRAIS_ANNEXES, 110_000);
  // ouverture du jour = clôture de la veille, d'après l'historique depuis la rentrée
  assert.deepEqual(CASH_OPENING, cashBalance(CASH_YEAR_OPENING, CASH_HISTORY));
});

// --- Encaissement ---------------------------------------------------------------
import { studentDues, defaultSelection, validateInstrument, buildReceipts } from '../src/rules/billing.js';
import { STUDENT_ACCOUNTS } from '../src/data/accounting.js';

const feesOf = (cls) => CLASS_FEES.find((r) => r.cls === cls);

test('encaissement : septembre payé, octobre proposé d\'office', () => {
  const toky = STUDENT_ACCOUNTS.find((s) => s.id === 'e2');
  const items = studentDues(toky, feesOf('5e'), DEFAULT_SETTINGS, '2026-10-13');
  assert.equal(items.find((i) => i.key === 'ECO-09').status, 'PAYE');
  assert.equal(items.find((i) => i.key === 'ECO-10').status, 'ECHU');
  assert.equal(items.find((i) => i.key === 'ECO-11').status, 'A_ECHOIR');
  assert.deepEqual(defaultSelection(items), ['ECO-10']);
  assert.equal(items.filter((i) => i.journal === 'ECOLAGE').length, 10);
});

test('nouvel élève en octobre : le compte commence en octobre', () => {
  const fy = STUDENT_ACCOUNTS.find((s) => s.id === 'e4');
  const items = studentDues(fy, feesOf('4e'), DEFAULT_SETTINGS, '2026-10-13');
  const months = items.filter((i) => i.journal === 'ECOLAGE');
  assert.equal(months[0].key, 'ECO-10');
  assert.equal(months.length, 9);                       // octobre → juin
  assert.ok(items.some((i) => i.key === 'INSCRIPTION')); // inscription, pas réinscription
  assert.equal(months[0].due, '2026-10-12');            // dû à la date d'arrivée, pas le 5
  assert.deepEqual(defaultSelection(items), ['INSCRIPTION', 'FASCICULE', 'ECO-10']); // pas de location tant que le lot de manuels n'est pas défini
});

test('Terminale : 9 mois, droits d\'examen dans un journal séparé', () => {
  const mamy = STUDENT_ACCOUNTS.find((s) => s.id === 'e3');
  const items = studentDues(mamy, feesOf('Terminale Générale'), DEFAULT_SETTINGS, '2026-10-13');
  assert.equal(items.filter((i) => i.journal === 'ECOLAGE').at(-1).key, 'ECO-05');
  assert.equal(items.find((i) => i.key === 'EXAMEN').status, 'PAYE');
});

test('moyens de paiement : espèces, chèque, virement uniquement', () => {
  assert.deepEqual(validateInstrument({ method: 'ESPECES' }), []);
  assert.equal(validateInstrument({ method: 'CHEQUE', ref: '', bank: '' }).length, 2);
  assert.ok(validateInstrument({ method: 'CHEQUE', ref: '12AB', bank: 'BNI Madagascar' })[0].includes('6 à 10 chiffres'));
  assert.deepEqual(validateInstrument({ method: 'VIREMENT', ref: 'BRD-55120', bank: 'BOA Madagascar' }), []);
  assert.equal(validateInstrument({ method: 'MVOLA' }).length, 1);
});

test('un reçu par journal', () => {
  const fy = STUDENT_ACCOUNTS.find((s) => s.id === 'e4');
  const items = studentDues(fy, feesOf('4e'), DEFAULT_SETTINGS, '2026-10-13');
  let n = 100;
  const receipts = buildReceipts(items, ['INSCRIPTION', 'FASCICULE', 'ECO-10', 'ECO-11'], { method: 'CHEQUE', ref: '4410275', bank: 'BNI Madagascar' }, () => n++);
  assert.deepEqual(receipts.map((r) => [r.journal, r.total]), [['FRAIS_ANNEXES', 700_000], ['ECOLAGE', 740_000]]);
  assert.ok(receipts.every((r) => r.ref === '4410275'));
});

// --- Notes et conseil de classe -------------------------------------------------
import { studentAverage, termValidation, generalAverage, classStats, notesCount } from '../src/rules/grading.js';
import { SERVICES, EVALUATIONS, GRADES, CLASS_SUBJECTS, competenciesFor, historyFor, levelOf } from '../src/data/grades.js';
import { mergeCompetencySets } from '../src/rules/grading.js';

test('moyenne pondérée ramenée sur 20 (barème /10, coefficient 2)', () => {
  // Aina : DS 16/20 ×2, interro 9/10 → 18/20, oral 17, exposé 16 → (32+18+17+16)/5 = 16,6
  assert.equal(studentAverage(EVALUATIONS.s1, GRADES.s1['RAKOTOARISOA Aina']), 16.6);
  // Tsiry : ABS non compté → (18+10+12)/4 = 10
  assert.equal(studentAverage(EVALUATIONS.s1, GRADES.s1['RAJAONARIVELO Tsiry']), 10);
  assert.equal(studentAverage([], {}), null);
});

test('trimestre : 4 évaluations minimum et aucune saisie à corriger', () => {
  const s1 = termValidation(EVALUATIONS.s1, SERVICES[0].students, GRADES.s1, 4);
  assert.equal(s1.missing, 0);
  assert.equal(s1.ok, false);                                   // « 1O » de Fanja à confirmer
  assert.deepEqual(s1.pending.map((p) => p.student), ['RAHARISON Fanja']);
  assert.deepEqual(s1.below, ['RAHARISON Fanja', 'RAJAONARIVELO Tsiry', 'RAMAROSON Fitia']);
  const fixed = { ...GRADES.s1, 'RAHARISON Fanja': { ...GRADES.s1['RAHARISON Fanja'], v3: '10' } };
  assert.equal(termValidation(EVALUATIONS.s1, SERVICES[0].students, fixed, 4).ok, true);
  const tle = termValidation(EVALUATIONS.s2, SERVICES[1].students, GRADES.s2, 4);
  assert.equal(tle.missing, 1);
  assert.deepEqual(tle.below, []);                              // pas de faux signalement « absences »
  const withEmpty = termValidation([...EVALUATIONS.s2, { id: 'w4', title: 'Exposé', scale: 20, coef: 1 }], SERVICES[1].students, GRADES.s2, 4);
  assert.equal(withEmpty.ok, false);                            // nouvelle note créée mais pas saisie
  assert.equal(withEmpty.empty.length, SERVICES[1].students.length);
  assert.equal(notesCount(EVALUATIONS.s1, fixed['RAHARISON Fanja']), 4);
});

test('moyenne générale : Arts plastiques, Musique et Vie de classe exclus', () => {
  const avgs = CLASS_SUBJECTS.map((s) => ({ ...s, avg: s.inAverage ? 12 : 20 }));
  assert.equal(generalAverage(avgs), 12);
  assert.equal(generalAverage([{ inAverage: true, avg: 10, coef: 1 }, { inAverage: true, avg: 16, coef: 2 }, { inAverage: true, avg: null }]), 14);
  assert.deepEqual(classStats([10, 12, null, 14]), { avg: 12, min: 10, max: 14 });
});

test('compétences : base proposée par niveau (collège) ou par série (lycée), issue des trimestres précédents', () => {
  assert.equal(levelOf('5e B'), '5e');
  assert.equal(levelOf('2de A'), '2de');
  assert.equal(levelOf('1re Générale'), '1re G');
  assert.equal(levelOf('1re STMG'), '1re STMG');
  assert.equal(levelOf('Terminale Générale'), 'Tle G');
  const emc1STMG = SERVICES.find((s) => s.id === 's3');
  const emc1G = SERVICES.find((s) => s.id === 's4');
  const base = competenciesFor(emc1STMG, DEFAULT_SETTINGS);
  assert.ok(base.length >= 3);
  assert.notDeepEqual(competenciesFor(emc1G, DEFAULT_SETTINGS), base);
  assert.equal(historyFor(emc1STMG).length, 3); // trois trimestres précédents
  assert.notDeepEqual(competenciesFor(SERVICES[0], DEFAULT_SETTINGS), competenciesFor(SERVICES[1], DEFAULT_SETTINGS)); // Management 1re ≠ Terminale
  // fusion sans doublon, sans tenir compte de la casse
  assert.deepEqual(mergeCompetencySets([{ items: ['Lire', 'Écrire'] }, { items: ['lire ', 'Compter'] }]), ['Lire', 'Écrire', 'Compter']);
});

import { councilProposal } from '../src/rules/grading.js';
test('conseil : proposition de mention ou d\'avertissement', () => {
  assert.equal(councilProposal(16.2, ['EXEMPLAIRE']), 'FELICITATIONS');
  assert.equal(councilProposal(14.5, []), 'COMPLIMENTS');
  assert.equal(councilProposal(11, ['ENCOURAGEMENTS']), 'ENCOURAGEMENTS');
  assert.equal(councilProposal(9.5, ['BAVARD', 'BAVARD', 'MANQUE_TRAVAIL']), 'AVERT_COMPORTEMENT');
  assert.equal(councilProposal(8, ['AVERT_TRAVAIL', 'MANQUE_TRAVAIL', 'BAVARD', 'AVERT_COMPORTEMENT']), 'AVERT_TRAVAIL_COMPORTEMENT');
  assert.equal(councilProposal(15, ['BAVARD']), 'COMPLIMENTS'); // un seul avis : pas d'avertissement
});

// --- Vie scolaire ------------------------------------------------------------------
import { validateMeasure, phoneReturnAt, isSchoolDay } from '../src/rules/discipline.js';

test('mesures : motif obligatoire, sanction réservée à la Direction', () => {
  assert.deepEqual(validateMeasure({ measureId: 'RETENUE', authorRole: 'PROFESSEUR', reason: 'Travail non fait', student: 'X' }), []);
  assert.ok(validateMeasure({ measureId: 'RETENUE', authorRole: 'PROFESSEUR', reason: ' ', student: 'X' })[0].includes('motif'));
  assert.ok(validateMeasure({ measureId: 'BLAME', authorRole: 'VIE_SCOLAIRE', reason: 'Insolence', student: 'X' })[0].includes('Direction'));
  for (const r of ['PROFESSEUR', 'VIE_SCOLAIRE', 'BUREAU']) assert.deepEqual(validateMeasure({ measureId: 'AVERTISSEMENT', authorRole: r, reason: 'Bavardages répétés', student: 'X' }), []);
  assert.deepEqual(validateMeasure({ measureId: 'BLAME', authorRole: 'DIRECTION', reason: 'Insolence', student: 'X' }), []);
});

// Calendrier d'exemple figé pour ces tests (indépendant du calendrier réel de l'école dans DEFAULT_SETTINGS)
const EXAMPLE_SETTINGS = { ...DEFAULT_SETTINGS, calendar: [...DEFAULT_SETTINGS.calendar.filter((c) => c.kind === 'FERIE'),
  { id: 'v1', kind: 'VACANCES', start: '2026-10-24', end: '2026-11-01' }, { id: 'v2', kind: 'VACANCES', start: '2026-12-19', end: '2027-01-03' }] };
test('téléphone : 24 h ou 5 jours ouvrés, vacances et week-ends exclus', () => {
  assert.equal(phoneReturnAt('2026-10-13T15:00', '24H', EXAMPLE_SETTINGS), '2026-10-14T15:00');
  assert.equal(phoneReturnAt('2026-10-13T15:00', '5J', EXAMPLE_SETTINGS), '2026-10-20T15:00');
  assert.equal(phoneReturnAt('2026-10-16T15:00', '48H', EXAMPLE_SETTINGS), '2026-10-20T15:00'); // vendredi → mardi
  assert.deepEqual([0, 1, 2].map((n) => phoneDurationFor('A', Array.from({ length: n }, () => ({ student: 'A' }))).duration), ['24H', '48H', '5J']);
  assert.equal(phoneReturnAt('2026-10-22T10:00', '5J', EXAMPLE_SETTINGS), '2026-11-05T10:00'); // vacances de la Toussaint
  assert.equal(phoneReturnAt('2026-12-18T09:00', '24H', EXAMPLE_SETTINGS), '2027-01-04T09:00'); // vacances de Noël
  assert.equal(phoneReturnAt('2026-12-17T10:00', '5J', EXAMPLE_SETTINGS), '2027-01-07T10:00');
  assert.equal(isSchoolDay('2026-10-14', EXAMPLE_SETTINGS), true); // octobre n'est pas gelé pour la vie scolaire
});

import { councilCsv } from '../src/rules/grading.js';
test('export de la grille : CSV pour Excel (point-virgule, virgule décimale)', () => {
  const csv = councilCsv({
    className: '1re STMG', term: '1er trimestre',
    subjects: [{ label: 'Français', inAverage: true }, { label: 'Musique', inAverage: false }],
    rows: [{ name: 'RAKOTOARISOA Aina', subjects: [{ avg: 15.5 }, { avg: 17 }], general: 15.5, abs: 0, late: 1, flags: 'Élève exemplaire', decision: 'Compliments', appreciation: 'Excellent trimestre; bravo.' }],
  });
  assert.ok(csv.startsWith('﻿Conseil de classe — 1re STMG'));
  const line = csv.split('\r\n')[2];
  assert.equal(line, 'RAKOTOARISOA Aina;15,5;17;15,5;0;1;Élève exemplaire;Compliments;"Excellent trimestre; bravo."');
  assert.ok(csv.split('\r\n')[1].includes('Musique (hors moy.)'));
});

import { studentNoteList, fmt2 } from '../src/rules/grading.js';
test('portail parent : notes chronologiques avec moyenne, max et min de la classe', () => {
  const list = studentNoteList(EVALUATIONS.s1, SERVICES[0].students, GRADES.s1, 'RAJAONARIVELO Tsiry');
  assert.deepEqual(list.map((n) => n.date), ['2026-09-24', '2026-10-01', '2026-10-06', '2026-10-08']);
  assert.equal(list[0].value, 9);
  assert.equal(fmt2(list[0].value), '9,00');
  assert.equal(list[0].max, 16);
  assert.equal(list[0].min, 7.5);
  assert.equal(list[1].status, 'ABSENT');                       // ABS : pas de note, mais l'évaluation apparaît
  assert.equal(list[2].avg, 12.67);                              // (15+10+17+9+13+12)/6 : « 1O » non confirmé et ABS exclus
});

import { phoneDurationFor, validateReturn, ackReminderDue } from '../src/rules/discipline.js';
test('téléphone : récidive → 5 jours ouvrés ; restitution à un parent pour 5 jours', () => {
  const phones = [{ student: 'A', duration: '24H' }];
  assert.deepEqual(phoneDurationFor('A', phones), { duration: '48H', previous: 1 });
  assert.deepEqual(phoneDurationFor('B', phones), { duration: '24H', previous: 0 });
  assert.deepEqual(validateReturn({ duration: '24H', toRole: 'ELEVE', toName: 'Lina' }), []);
  assert.equal(validateReturn({ duration: '5J', toRole: 'ELEVE', toName: 'Hery' }).length, 1);
  assert.deepEqual(validateReturn({ duration: '5J', toRole: 'PARENT', toName: 'M. Randriamampianina (père)' }), []);
});

test('« Je suis informé.e » : relance après 48 h sans réponse', () => {
  assert.equal(ackReminderDue('2026-10-11T08:00', null, '2026-10-13T09:00'), true);
  assert.equal(ackReminderDue('2026-10-12T12:00', null, '2026-10-13T09:00'), false);
  assert.equal(ackReminderDue('2026-10-08T08:00', '2026-10-08T19:00', '2026-10-13T09:00'), false);
});

import { isPublished, parentPublishOn } from '../src/rules/grading.js';
test('« Ramener sur 20 » : la note compte sur 20 ou en points dans son barème', () => {
  const g = { e1: '8', e2: '14' };
  const on = [{ id: 'e1', scale: 10, coef: 1 }, { id: 'e2', scale: 20, coef: 1 }];
  assert.equal(studentAverage(on, g), 15);                                  // (16 + 14) / 2
  const off = [{ id: 'e1', scale: 10, coef: 1, normalize: false }, { id: 'e2', scale: 20, coef: 1 }];
  assert.equal(studentAverage(off, g), 14.67);                              // 22 points / 30 → 14,67
});

test('publication : élèves à la date choisie, parents un jour après', () => {
  const ev = { date: '2026-10-13', publishOn: '2026-10-14' };
  assert.equal(parentPublishOn(ev, DEFAULT_SETTINGS), '2026-10-15');
  assert.equal(isPublished(ev, 'ELEVE', '2026-10-14', DEFAULT_SETTINGS), true);
  assert.equal(isPublished(ev, 'PARENT', '2026-10-14', DEFAULT_SETTINGS), false);
  assert.equal(isPublished(ev, 'PARENT', '2026-10-15', DEFAULT_SETTINGS), true);
});

// --- Terminale : Parcoursup et Campus France --------------------------------------
import { higherEdSteps, exportWindowOpen, campusFranceCsv } from '../src/rules/orientation.js';
test('Terminale : Parcoursup pour tous, puis Campus France et TLScontact si visa', () => {
  assert.deepEqual(higherEdSteps(['FR']), ['PARCOURSUP']);
  assert.deepEqual(higherEdSteps(['MG']), ['PARCOURSUP', 'CAMPUS_FRANCE', 'TLS']);
  assert.deepEqual(higherEdSteps(['MG', 'FR']), ['PARCOURSUP']);        // double nationalité : pas de visa
  assert.deepEqual(higherEdSteps(['KM']), ['PARCOURSUP', 'CAMPUS_FRANCE', 'TLS']);
});

test('export Campus France : après le Bac, jusqu\'à début septembre', () => {
  const w = { opensOn: '2027-07-05', closesOn: '2027-09-05' };
  assert.equal(exportWindowOpen('2026-10-13', w), false);
  assert.equal(exportWindowOpen('2027-08-01', w), true);
  const csv = campusFranceCsv([{ lastName: 'RANDRIA', firstName: 'Mamy', birthDate: '2008-04-02', nationalities: ['MG'], cls: 'Terminale Générale', bac: 'Admis', mention: 'Bien', email: 'm@ex.mg' }]);
  assert.equal(csv.split('\r\n')[1], 'RANDRIA;Mamy;02/04/2008;MG;Terminale Générale;Admis;Bien;Parcoursup + Campus France (Études en France) + TLScontact (visa);m@ex.mg');
});

import { formatDateFr } from '../src/rules/calendar.js';
test('dates en français : « 1er » pour le premier du mois', () => {
  assert.equal(formatDateFr('2026-10-01'), 'jeudi 1er octobre 2026');
  assert.equal(formatDateFr('2027-01-20'), 'mercredi 20 janvier 2027');
});

import { competencyProposals } from '../src/rules/grading.js';
test('compétences : base proposée + compétences écrites par l\'enseignant', () => {
  const base = ['Chercher', 'Modéliser', 'Raisonner'];
  assert.deepEqual(competencyProposals(base, []), base);
  assert.deepEqual(competencyProposals(base, ['modéliser ', 'Analyser un document']), ['Chercher', 'Raisonner']);
});

import { amountInWords } from '../src/rules/finance.js';
test('reçu : montant en toutes lettres', () => {
  assert.equal(amountInWords(360_000), 'trois cent soixante mille ariary');
  assert.equal(amountInWords(1_440_000), 'un million quatre cent quarante mille ariary');
  assert.equal(amountInWords(80_000), 'quatre-vingts mille ariary');
  assert.equal(amountInWords(71_500), 'soixante et onze mille cinq cents ariary');
  assert.equal(amountInWords(200_000), 'deux cent mille ariary');
  assert.equal(amountInWords(2_070_000), 'deux millions soixante-dix mille ariary');
  assert.equal(amountInWords(91_000), 'quatre-vingt-onze mille ariary');
});

import { isLastPlanMonth } from '../src/rules/calendar.js';
test('relances : 10 j, puis 15 j, puis 10 j après l\'étape précédente ; dernier mois 5 / 5 / 5', () => {
  // 5 novembre : relance le 19/11, avertissement le 10/12, mise à pied le 7/01 (vacances de Noël non comptées)
  assert.deepEqual(dunningSchedule('2026-11-05', SJ), { due: '2026-11-05', relance: '2026-11-19', warning: '2026-12-10', suspension: '2027-01-07' });
  // Mai = dernier mois des 1re/Tle (plan 3) : 5 jours à chaque étape, Ascension (6 mai) non comptée
  assert.equal(isLastPlanMonth('2027-05-05', 3, S), true);
  assert.equal(isLastPlanMonth('2027-05-05', 0, S), false); // collège : dernier mois = juin
  assert.deepEqual(dunningSchedule('2027-05-05', S, { lastMonth: true }), { due: '2027-05-05', relance: '2027-05-13', warning: '2027-05-21', suspension: '2027-05-28' });
  assert.match(dunningStages(SJ)[0].delay, /10 jours comptés après l'étape précédente \(dernier mois : 5\)/);
});

import { monthlyCashReport, cashMonthCsv, methodOf } from '../src/rules/accounting.js';
test('caisse : export mensuel (soldes d\'ouverture et de clôture, modes, journaux)', () => {
  const H = [
    { date: '2026-09-07', time: '08:00', dir: 'IN', journal: 'ECOLAGE', method: 'Espèces', amount: 400_000, label: 'Sept', nature: 'Encaissement famille', agent: 'A' },
    { date: '2026-10-02', time: '09:00', dir: 'IN', journal: 'ECOLAGE', method: 'Chèque n° 1234567', amount: 300_000, label: 'Oct', nature: 'Encaissement famille', agent: 'A' },
    { date: '2026-10-02', time: '10:00', dir: 'OUT', journal: 'ECOLAGE', method: 'Espèces', amount: 100_000, label: 'Dépôt', nature: 'Dépôt en banque', agent: 'A' },
    { date: '2026-10-05', time: '10:00', dir: 'IN', journal: 'DROITS_EXAMEN', method: 'Virement — bordereau 9', amount: 600_000, label: 'Bac', nature: 'Encaissement famille', agent: 'A' },
  ];
  const r = monthlyCashReport({ ECOLAGE: 50_000, FRAIS_ANNEXES: 0, DROITS_EXAMEN: 0 }, H, '2026-10', ['ECOLAGE', 'FRAIS_ANNEXES', 'DROITS_EXAMEN']);
  assert.equal(r.opening.ECOLAGE, 450_000);   // ouverture d'octobre = clôture de septembre
  assert.equal(r.closing.ECOLAGE, 650_000);
  assert.deepEqual(r.byMethod.Chèque, { in: 300_000, out: 0 });
  assert.deepEqual(r.totals, { in: 900_000, out: 100_000 });
  assert.equal(r.movements.length, 3);
  assert.equal(methodOf({ method: 'Virement — bordereau 9' }), 'Virement');
  const csv = cashMonthCsv(r, { site: 'Tamatave', journalLabels: { ECOLAGE: 'Frais de scolarité', FRAIS_ANNEXES: 'Frais annexes', DROITS_EXAMEN: 'Droits d\'examen' } });
  assert.match(csv, /^﻿Caisse Tamatave — 10\/2026/);
  assert.match(csv, /Frais de scolarité;450000;300000;100000;650000/);
  assert.match(csv, /02\/10\/2026;09:00;Entrée;Encaissement famille;Oct;Frais de scolarité;Chèque n° 1234567;A;300000;/);
});

import { nextPreregStep, nextClass, validateProfile, accountsFor, missingDocuments } from '../src/rules/enrollment.js';
test('inscriptions : pré-inscription, fiche élève, comptes', () => {
  assert.equal(nextPreregStep('DEMANDE'), 'DOSSIER');
  assert.equal(nextPreregStep('ENTRETIEN'), 'ACCEPTEE');
  assert.equal(nextPreregStep('ACCEPTEE'), null); // se convertit en inscription
  assert.equal(nextClass('3e'), '2de');
  assert.equal(nextClass('1re STMG'), 'Terminale STMG');
  assert.equal(nextClass('Terminale Générale'), null);
  const p = { lastName: 'RAKOTO', firstName: 'Éléa', birthDate: '2013-04-02', nationalities: ['MG'], cls: '6e', previousSchool: 'EPP Tamatave', previousSystem: 'MALGACHE',
    guardians: [{ name: 'Mme Rakoto Voahangy', relation: 'Mère', phone: '+261 34 12 345 67', email: 'voahangy@exemple.mg', payer: true }, { name: 'M. Rakoto', relation: 'Père', phone: '+261 32 11 222 33' }] };
  assert.deepEqual(validateProfile(p), []);
  assert.ok(validateProfile({ ...p, guardians: [{ ...p.guardians[0], payer: false }] }).includes('Indiquer le responsable qui règle les frais.'));
  assert.ok(validateProfile({ ...p, previousSchool: '' }).length === 1);
  assert.deepEqual(validateProfile({ ...p, previousSchool: '' }, { kind: 'REINSCRIPTION' }), []);
  const acc = accountsFor(p);
  assert.equal(acc[0].login, 'ra.elea'); // identifiant court : 2 lettres du nom + prénom, sans e-mail
  assert.equal(acc[1].email, 'voahangy@exemple.mg'); // l'e-mail ne sert qu'en cas de code oublié
  assert.ok(acc.every((a) => a.login && !a.login.includes('@')));
  assert.equal(missingDocuments({ cls: '5e', documents: ['PHOTOS'] }, 'REINSCRIPTION').length, 0); // plus de carnet de vaccination (collège et lycée)
  assert.deepEqual(missingDocuments({ cls: 'Terminale STMG', documents: ['PHOTOS'] }, 'REINSCRIPTION').map((d) => d.id), ['ACTE']);
  assert.deepEqual(missingDocuments({ cls: '6e', documents: [] }, 'INSCRIPTION').map((d) => d.id), ['ACTE', 'PHOTOS', 'BULLETINS']);
});

import { parseTable, normalizeClass, normalizePhones, analyzeStudents, parseAssignments, nationalityCode } from '../src/rules/importer.js';
test('import Excel : classes, téléphones, nationalités, contrôles', () => {
  assert.equal(normalizeClass('1e STMG'), '1re STMG');
  assert.equal(normalizeClass('1e Générale'), '1re Générale');
  assert.equal(normalizeClass('Tle Générale'), 'Terminale Générale');
  assert.equal(normalizeClass('Tle STMG'), 'Terminale STMG');
  assert.equal(normalizeClass('2nde'), '2de');
  assert.equal(normalizeClass('6e'), '6e');
  assert.deepEqual(normalizePhones('03 40 97 71 50').map((p) => p.value), ['+261 34 09 771 50']);
  assert.equal(normalizePhones('0389586083 / 0347450018').length, 2);
  assert.equal(nationalityCode('Canadienne'), 'CA');
  assert.equal(nationalityCode('Yemenite'), 'YE');
  // Données FICTIVES au format du fichier de l'établissement
  const text = [
    'N°\tClasse\tNom\tPrénom\tNée le\tLieu de naissance\tNationalité (en +)\tExamen FR\tAdresse @\tContact',
    '3E-001\t3e\tRAKOTO\tFanja\t12/03/2012\tToamasina, Madagascar\tMalgache\tDNB\tfanja@exemple.mg\t03 40 00 00 00',
    '3E-003\t3e\tRABE\tLova\t01/02/2012\tAllemande\t\tDNB\t\t',
    '3E-004\t3e\t\t\t\t\t\t\t\t',
    '4E-001\t4e\tRASOA\t\t\t\t\t\t\t',
    '3E-003\t3e\tRAVO\tNoro\t\t\t\t\t\t',
  ].join('\n');
  const a = analyzeStudents(parseTable(text).rows);
  assert.equal(a.students.length, 4);
  const dup = a.students.find((s) => s.student.lastName === 'RAVO');
  assert.equal(dup.student.suggestedNumber, '3E-004');         // doublon : n° libre proposé
  assert.notEqual(dup.student.id, '3E-003');                   // identifiant unique malgré le doublon
  assert.deepEqual(a.ignored.map((i) => i.number), ['3E-004']);
  assert.deepEqual(a.gaps, ['3E-002']);
  const lova = a.students.find((s) => s.student.firstName === 'Lova');
  assert.equal(a.nationalityIsExtra, true);
  assert.deepEqual(lova.student.nationalities, ['MG', 'DE']);     // « en + » : malgache ET allemande (déplacée depuis « Lieu de naissance »)
  assert.deepEqual(a.students.find((s) => s.student.lastName === 'RASOA').student.nationalities, ['MG']); // vide = malgache
  assert.ok(lova.issues.some((i) => /déplacée/.test(i.text)));
  assert.ok(a.students.find((s) => s.student.lastName === 'RASOA').issues.some((i) => i.level === 'error' && /Prénom/.test(i.text)));
  assert.equal(a.students[0].student.birthDate, '2012-03-12');
  const p = parseAssignments(parseTable('NOM\tMatière\tClasse\nMme Rabe\tSES, Eco-Droit, Spé Mathématiques\t2nde - 1e STMG - Tle STMG').rows);
  // Économie et Droit : deux matières distinctes
  assert.deepEqual(p[0], { name: 'Mme Rabe', subjects: ['SES', 'Économie', 'Droit', 'Spécialité Mathématiques'], classes: ['2de', '1re STMG', 'Terminale STMG'] });
});

import { seniority, parseEntry, accord, certificateNumber, demoAppreciation, schoolYearLabel, classLongName, frDate } from '../src/rules/documents.js';
test('ancienneté, certificat, appréciations de démonstration', () => {
  assert.deepEqual(seniority('2026-09-01'), { isNew: true, years: 0, label: 'Nouvel élève' });
  assert.equal(seniority('2024-09-02').years, 2);
  assert.equal(seniority('2024-09-02').label, 'Ancien élève · 2 ans dans l\'établissement');
  assert.equal(seniority('2026-03-10').years, 1);              // entré en mars 2026 : année 2025-2026
  assert.equal(seniority(''), null);
  assert.equal(parseEntry('2024'), '2024-09-01');
  assert.equal(parseEntry('2 ans'), '2024-09-01');
  assert.equal(parseEntry('Nouveau'), '2026-09-01');
  assert.equal(parseEntry('03/09/2022'), '2022-09-03');
  assert.equal(parseEntry('2023-2024'), '2023-09-01');
  assert.equal(parseEntry('???'), null);
  assert.equal(accord('F', 'né', 'née'), 'née');
  assert.equal(accord('', 'inscrit', 'inscrite'), 'inscrit(e)');
  assert.equal(certificateNumber(42), 'CS-2026-0042');
  assert.equal(schoolYearLabel('2026-10-13'), '2026-2027');
  assert.equal(classLongName('2de'), 'Seconde Générale');
  assert.equal(classLongName('Terminale Générale'), 'Terminale Générale');
  assert.equal(classLongName('1re STMG'), 'Première STMG');
  assert.equal(frDate('2011-07-05'), '05/07/2011');
  for (const a of [18, 15, 13, 11, 7, null]) assert.ok(checkAppreciation(demoAppreciation(a)).ok, `appréciation conforme (${a})`);
});

import { subjectsOf, specialtyErrors, subjectClassAverage, classLine } from '../src/rules/bulletin.js';
import { TLE_G_SUBJECTS, TLE_G_STUDENTS } from '../src/data/bulletins.js';
test('bulletin de Terminale : 2 spécialités sur 3 selon l\'élève', () => {
  const st = { specialties: ['MATHS', 'PC'] };
  const ids = subjectsOf(st, TLE_G_SUBJECTS).map((s) => s.id);
  assert.ok(ids.includes('SPE_MATHS') && ids.includes('SPE_PC') && !ids.includes('SPE_SVT'));
  assert.equal(ids.length, TLE_G_SUBJECTS.length - 1);
  assert.deepEqual(specialtyErrors('Terminale Générale', ['MATHS']), ['Terminale Générale : 2 spécialités à choisir (1 choisie).']);
  assert.deepEqual(specialtyErrors('Terminale Générale', ['MATHS', 'SVT']), []);
  assert.deepEqual(specialtyErrors('3e', []), []);
  // moyenne de classe d'une spécialité : seulement les élèves qui la suivent
  const svt = TLE_G_STUDENTS.filter((s) => s.specialties.includes('SVT'));
  assert.equal(subjectClassAverage('SPE_SVT', TLE_G_STUDENTS), subjectClassAverage('SPE_SVT', svt));
  assert.equal(classLine('Terminale Générale', ['MATHS', 'PC']), 'Classe de Tle Générale - Spécialités Mathématiques et Physique-Chimie');
});

test('spécialités : lecture de la colonne d\'import et contrôle', async () => {
  const { parseSpecialties, specialtyErrors } = await import('../src/rules/bulletin.js');
  assert.deepEqual(parseSpecialties('Maths, PC'), ['MATHS', 'PC']);
  assert.deepEqual(parseSpecialties('Mathématiques et Sciences de la vie et de la Terre'), ['MATHS', 'SVT']);
  assert.deepEqual(parseSpecialties('Spé Maths / Physique-Chimie'), ['MATHS', 'PC']);
  assert.deepEqual(specialtyErrors('Terminale Générale', parseSpecialties('Maths / SVT')), []);
  const { normalizeStudentRow } = await import('../src/rules/importer.js');
  const r = normalizeStudentRow({ line: 2, 'N°': 'TG-001', Nom: 'TEST', Prénom: 'Élève', Classe: 'Tle G', 'Née le': '01/01/2009', Spécialités: 'Maths, PC' });
  assert.deepEqual(r.student.specialties, ['MATHS', 'PC']);
});

test('caisse : annulation de reçu validée par la Direction, clôture et versement', async () => {
  const c = await import('../src/rules/cashControl.js');
  const r = { number: 'ECO-TMV-00413', status: 'VALIDE', total: 420_000 };
  assert.ok(c.requestCancel(r, { by: 'Mme Hanta', reason: 'court', at: 't' }).error);
  const asked = c.requestCancel(r, { by: 'Mme Hanta', reason: 'Erreur d\'élève : payé pour le frère', at: 't' });
  assert.equal(asked.receipt.status, 'ANNULATION_DEMANDEE');
  assert.ok(c.decideCancel(asked.receipt, { by: 'Mme Hanta', role: 'BUREAU', approve: true, at: 't' }).error);
  const done = c.decideCancel(asked.receipt, { by: 'Mme Marguerite', role: 'DIRECTION', approve: true, at: 't2' });
  assert.equal(done.receipt.status, 'ANNULE');
  assert.equal(done.log.action, 'Annulation validée');
  assert.ok(c.decideCancel(asked.receipt, { by: 'Mme Marguerite', role: 'DIRECTION', approve: false, at: 't2' }).error, 'refus sans raison');
  // clôture : fond 200 000 + 420 000 espèces − 85 000 = 535 000
  const mv = [{ dir: 'IN', method: 'Espèces', amount: 420_000 }, { dir: 'IN', method: 'Chèque n° 1', amount: 350_000 }, { dir: 'OUT', method: 'Espèces', amount: 85_000 }];
  assert.equal(c.expectedCash(200_000, mv), 535_000);
  assert.equal(c.countTotal({ 20000: 26, 5000: 3, 100: 50 }), 540_000);
  assert.equal(c.closingCheck(535_000, 540_000).errors.length, 1);
  assert.equal(c.closingCheck(535_000, 535_000).status, 'JUSTE');
  assert.ok(c.depositAlert(3_500_000, '2026-10-09', '2026-10-13').alert);
  assert.deepEqual(c.validateDeposit({ amount: 100, bank: 'BOA', slip: '55' }, 50), ['Le versement dépasse les espèces en caisse.']);
});

test('réductions : redoublant (−25 % scolarité, −50 % inscription), exonération des proches', async () => {
  const { reductionAmount, studentDues } = await import('../src/rules/billing.js');
  const { DEFAULT_SETTINGS } = await import('../src/data/settings.js');
  const { CLASS_FEES } = await import('../src/data/accounting.js');
  assert.equal(reductionAmount(450_000, 25), 112_500);
  assert.equal(reductionAmount(340_000, 33), 112_200);
  assert.equal(reductionAmount(100_000, 150), 100_000);
  const fees = CLASS_FEES.find((f) => f.cls === 'Terminale Générale');
  const redoublant = { isNew: false, enrolledOn: '2026-09-01', paid: [], reduction: { label: 'Redoublant en Terminale', rates: { ECOLAGE: 25, INSCRIPTION: 50 } } };
  const items = studentDues(redoublant, fees, DEFAULT_SETTINGS, '2026-10-13');
  assert.equal(items.find((i) => i.key === 'ECO-09').amount, fees.ecolage * 0.75);
  assert.equal(items.find((i) => i.key === 'REINSCRIPTION').amount, fees.reinscription / 2);
  assert.equal(items.find((i) => i.key === 'FASCICULE').amount, fees.fascicule, 'autres frais à 100 %');
  const proche = { ...redoublant, reduction: { label: 'Exonération famille et proches', rates: { ECOLAGE: 100, INSCRIPTION: 0 } } };
  const items2 = studentDues(proche, fees, DEFAULT_SETTINGS, '2026-10-13');
  assert.equal(items2.find((i) => i.key === 'ECO-09').status, 'EXONERE');
  assert.equal(items2.find((i) => i.key === 'REINSCRIPTION').amount, fees.reinscription);
});

test('manuels : prêt selon le stock, retour, perte à régler et blocage du bulletin', async () => {
  const m = await import('../src/rules/manuals.js');
  let manual = { id: 'm1', title: 'Management 1re STMG', stock: { NEUF: 1, BON: 0, USE: 0, DECHIRE: 3 } };
  assert.ok(m.lend(manual, [], { student: 'A', cls: '1re STMG', state: 'DECHIRE', on: 'd' }).error);
  assert.ok(m.lend(manual, [], { student: 'A', cls: '1re STMG', state: 'BON', on: 'd' }).error);
  const r = m.lend(manual, [], { student: 'A', cls: '1re STMG', state: 'NEUF', on: '2026-09-07', dueBack: '2027-06-30' });
  manual = r.manual;
  assert.equal(manual.stock.NEUF, 0);
  assert.ok(m.lend(manual, [r.loan], { student: 'A', cls: '1re STMG', state: 'NEUF', on: 'd' }).error);
  assert.equal(m.totalCopies(manual, [r.loan]), 4);
  const lost = m.giveBack(manual, r.loan, { state: 'PERDU', on: '2026-10-10' });
  assert.equal(lost.loan.charge, 'A_REGLER');
  assert.equal(m.manualBlocks('A', [lost.loan], [manual], '2026-10-13').length, 1);
  const back = m.giveBack(manual, r.loan, { state: 'USE', on: '2027-06-20' });
  assert.equal(back.manual.stock.USE, 1);
  assert.equal(back.loan.charge, null);
  assert.equal(m.manualBlocks('A', [back.loan], [manual], '2027-07-01').length, 0);
  assert.equal(m.manualBlocks('A', [r.loan], [manual], '2027-07-01').length, 1, 'non rendu après la date prévue');
});

test('versements : rappel le mercredi et le vendredi, jour manqué signalé', async () => {
  const { depositReminder } = await import('../src/rules/cashControl.js');
  const tue = depositReminder('2026-10-13', ['2026-10-09']);
  assert.equal(tue.next, '2026-10-14');
  assert.equal(tue.nextDay, 'mercredi');
  assert.equal(tue.missed, null);
  assert.equal(depositReminder('2026-10-14', ['2026-10-09']).dueToday, true);
  assert.equal(depositReminder('2026-10-14', ['2026-10-14']).dueToday, false);
  const thu = depositReminder('2026-10-15', ['2026-10-09']);
  assert.equal(thu.missed, '2026-10-14', 'versement du mercredi oublié');
});

test('manuels : lot de la classe, location 25 000 Ar, cahiers vendus, spécialités', async () => {
  const m = await import('../src/rules/manuals.js');
  const { MANUALS, RENTAL_PRICE } = await import('../src/data/manuals.js');
  const pc = m.kitFor('Terminale Générale', ['MATHS', 'PC'], MANUALS);
  assert.ok(pc.some((x) => x.specialty === 'PC') && !pc.some((x) => x.specialty === 'SVT'));
  const t = m.kitTotals(pc);
  assert.equal(t.rental, t.rentalCount * RENTAL_PRICE);
  assert.ok(t.soldCount >= 1);
  const cahier = { id: 'c', title: 'Cahier', returnable: false, stock: { NEUF: 1, BON: 0, USE: 0, DECHIRE: 0 } };
  const r = m.lend(cahier, [], { student: 'A', cls: '6e', state: 'NEUF', on: 'd' });
  assert.equal(r.loan.sold, true);
  assert.equal(m.manualBlocks('A', [r.loan], [cahier], '2030-01-01').length, 0, 'un cahier gardé ne bloque rien');
  assert.ok(m.lend({ ...cahier, stock: { NEUF: 5 } }, [r.loan], { student: 'A', cls: '6e', state: 'NEUF', on: 'd' }).error, 'déjà remis');
});

test('semaine des salaires : dernière semaine de cours du mois, pas de rappel de versement', async () => {
  const c = await import('../src/rules/cashControl.js');
  const cal = [{ kind: 'VACANCES', start: '2026-10-24', end: '2026-11-01' }];
  assert.equal(c.lastSchoolDayOfMonth('2026-10-13', cal), '2026-10-23', 'vacances de la Toussaint dès le 24');
  const w = c.salaryWindow('2026-10-13', cal);
  assert.equal(w.start, '2026-10-19');
  assert.equal(w.active, false);
  assert.equal(c.salaryWindow('2026-10-21', cal).active, true);
  assert.equal(c.salaryWindow('2026-10-21', cal, { paid: true }).active, false, 'salaires payés : les rappels reprennent');
  const r = c.depositReminder('2026-10-21', ['2026-10-16'], [3, 5], w.inWindow);
  assert.equal(r.dueToday, false, 'mercredi 21 : pas de rappel pendant la semaine des salaires');
  assert.equal(r.missed, null);
});

test('bibliothèque : un mois pour les élèves, prolongation avec le livre, pas de limite pour les professeurs', async () => {
  const l = await import('../src/rules/library.js');
  const e = l.borrow('ROM-0001', [], { borrower: 'RANDRIA Mamy', kind: 'ELEVE', cls: 'Terminale Générale', on: '2026-10-13' }).loan;
  assert.equal(e.due, '2026-11-12');
  assert.ok(l.borrow('ROM-0001', [e], { borrower: 'X', kind: 'ELEVE', on: '2026-10-14' }).error);
  assert.ok(l.renew(e, { on: '2026-11-10', presented: false }).error);
  assert.equal(l.renew(e, { on: '2026-11-10', presented: true }).loan.due, '2026-12-10');
  const p = l.borrow('ANN-0002', [], { borrower: 'Mme Ranaivo', kind: 'PROF', on: '2026-10-13' }).loan;
  assert.equal(p.due, null);
  assert.equal(l.overdueLoans([e, p], '2026-12-01').length, 1);
  assert.equal(l.nextCode('ROMAN', [{ copies: [{ code: 'ROM-0007' }, { code: 'ANN-0009' }] }]), 'ROM-0008');
  assert.equal(l.designation({ title: 'L\'Étranger', author: 'Albert Camus', editor: 'Gallimard', collection: 'Folio', year: 1972 }), 'L\'Étranger — Albert Camus — Gallimard (Folio, 1972)');
});

test('engagements sur le bulletin : accord et nombre de délégués', async () => {
  const e = await import('../src/rules/engagements.js');
  assert.deepEqual(e.engagementLabels(['DELEGUE', 'SUPPLEANT'], 'F'), ['Déléguée de classe', 'Déléguée suppléante']);
  assert.deepEqual(e.engagementLabels(['DELEGUE']), ['Délégué(e) de classe']);
  assert.equal(e.engagementErrors({ a: ['DELEGUE'], b: ['DELEGUE'], c: ['DELEGUE'] }).length, 1);
});

test('attestations de l\'établissement : imprimées à part des engagements', async () => {
  const e = await import('../src/rules/engagements.js');
  assert.deepEqual(e.engagementLabels(['DELEGUE', 'ASSR1'], 'M'), ['Délégué de classe']);
  assert.deepEqual(e.attestationLabels(['DELEGUE', 'ASSR1', 'NUMERIQUE']), ['Sécurité routière niveau 1 (programme ASSR 1)', 'Compétences numériques (référentiel Pix / B2i)']);
});

test('paie : taux horaire en vigueur selon la date d\'effet, historique des augmentations', async () => {
  const p = await import('../src/rules/payroll.js');
  const rates = [{ staffId: 'x', rate: 18_000, from: '2024-09-01' }, { staffId: 'x', rate: 20_000, from: '2025-09-01' }, { staffId: 'x', rate: 22_000, from: '2026-09-01' }];
  assert.equal(p.rateOn(rates, 'x', '2026-10-01'), 22_000);
  assert.equal(p.rateOn(rates, 'x', '2026-06-01'), 20_000);
  assert.equal(p.rateOn(rates, 'x', '2024-01-01'), null);
  assert.deepEqual(p.rateHistory(rates, 'x').map((r) => r.increase), [10, 11.1, null]);
  assert.equal(p.payOf({ byHour: true, hours: 74 }, 22_000), 1_628_000);
  assert.equal(p.payOf({ monthly: 950_000 }), 950_000);
});

test('appel : état des séances selon l\'heure et bilan', async () => {
  const a = await import('../src/rules/attendance.js');
  const now = { date: '2026-10-13', time: '10:20' };
  const s = (date, start, end) => ({ date, start, end });
  assert.equal(a.sessionState(s('2026-10-13', '10:00', '12:00'), now), 'EN_COURS');
  assert.equal(a.sessionState(s('2026-10-13', '10:25', '11:00'), now), 'EN_COURS', 'ouvert 10 min avant');
  assert.equal(a.sessionState(s('2026-10-13', '13:30', '15:30'), now), 'A_VENIR');
  assert.equal(a.sessionState(s('2026-10-12', '15:30', '17:00'), now), 'OUBLIE');
  assert.equal(a.sessionState(s('2026-10-12', '15:30', '17:00'), now, { at: '15:35' }), 'FAIT');
  const t = a.tally(['A', 'B', 'C', 'D'], { B: { status: 'A' }, C: { status: 'R', minutes: 10 } });
  assert.equal(t.present, 2);
  assert.deepEqual([t.absent, t.late], [['B'], ['C']]);
});

test('grilles de notes : rangs, matières non suivies, export complet', async () => {
  const g = await import('../src/rules/gradeSheet.js');
  assert.deepEqual(g.ranks([12, 15, null, 15]), [3, 1, null, 1]);
  const subjects = [{ id: 'A', label: 'Maths', inAverage: true }, { id: 'B', label: 'SVT', inAverage: true }];
  const sheet = g.averagesSheet({ subjects, rows: [{ name: 'X', avgs: { A: 12, B: undefined } }, { name: 'Y', avgs: { A: 14, B: 10 } }] });
  assert.equal(sheet.rows[0].general, 12, 'spécialité non suivie hors moyenne');
  assert.equal(sheet.stats.B.avg, 10);
  const out = g.averagesCsv({ title: 'Grille', subjects, sheet });
  assert.ok(out.includes('non suivie') && out.includes('Moyenne de la classe') && out.includes('Rang'));
  const d = g.detailSheet({ evaluations: [{ id: 'e1', title: 'DS', date: '2026-10-01', scale: 20, coef: 1 }], students: ['X', 'Y'], grades: { X: { e1: '15' }, Y: { e1: 'ABS' } } });
  assert.equal(d.evStats[0].avg, 15);
  assert.equal(g.cellText(d.rows[1].cells[0]), 'ABS');
});

import { accessCode, guardianKey, nationalityLabels, toggleNationality, hasOtherNationality, nextMatricule } from '../src/rules/enrollment.js';
test('un code personnel par responsable, nationalités proposées', () => {
  const p = { lastName: 'RAKOTO', firstName: 'Éléa', cls: '6e', guardians: [
    { name: 'Mme Rakoto Voahangy', relation: 'Mère', phone: '+261 34 12 345 67', email: 'voahangy@exemple.mg' },
    { name: 'M. Rakoto Fidy', relation: 'Père', phone: '+261 32 11 222 33', email: '' }] };
  const [, mere, pere] = accountsFor(p);
  assert.match(mere.code, /^\d{4} \d{4}$/);
  assert.notEqual(mere.code, pere.code); // deux parents, deux accès
  assert.notEqual(pere.login, mere.login);
  assert.equal(accessCode(guardianKey(p.guardians[0])), mere.code); // même parent, même code pour ses autres enfants
  assert.deepEqual(nationalityLabels(['MG', 'FR', 'KM']), ['Malgache', 'Française', 'Autre (KM)']);
  assert.deepEqual(nationalityLabels(['MG', 'XX'], 'Comorienne'), ['Malgache', 'Comorienne']);
  const on = '2026-12-14';
  assert.equal(nextMatricule('Terminale Générale', ['TMV26-001', 'TMV26-002', 'TNR26-005', '6E-009'], { on }), 'TMV26-003');
  assert.equal(nextMatricule('6e', ['TMV26-001', 'TMV26-004'], { on }), 'TMV26-005'); // un départ ne fait pas reculer
  assert.equal(nextMatricule('1re STMG', [], { site: 'TANA', on }), 'TNR26-001');
  assert.equal(nextMatricule('1re STMG', ['TNR26-004'], { site: 'TANA', on: '2027-09-02' }), 'TNR27-001');
  assert.ok(hasOtherNationality(['MG', 'KM']));
  assert.deepEqual(toggleNationality(['MG', 'KM'], 'XX'), ['MG']);
  assert.deepEqual(toggleNationality(['MG'], 'XX'), ['MG', 'XX']);
  assert.deepEqual(toggleNationality(['MG', 'FR'], 'FR'), ['MG']);
});

import { shortNames, usualFirstName, splitFullName } from '../src/rules/names.js';
test('prénom d\'usage dans les grilles, initiale en cas de doublon', () => {
  assert.deepEqual(splitFullName('RAKOTO ANDRIA Ny Aina'), { last: 'RAKOTO ANDRIA', first: 'Ny Aina' });
  assert.equal(usualFirstName({ firstName: 'Jean Hery', usualName: 'Hery' }), 'Hery');
  assert.equal(usualFirstName({ firstName: 'Jean Hery' }), 'Jean');
  const m = shortNames(['RAKOTO Jean Hery', 'RABE Hery', 'RASOA Mialy', 'RANDRIA Mialy Fanja'], [{ lastName: 'RAKOTO', firstName: 'Jean Hery', usualName: 'Hery' }]);
  assert.equal(m.get('RAKOTO Jean Hery'), 'Hery R.');
  assert.equal(m.get('RABE Hery'), 'Hery R.');
  assert.equal(m.get('RASOA Mialy'), 'Mialy R.');
  const n = shortNames(['RAKOTO Jean Hery', 'RASOA Mialy'], [{ lastName: 'RAKOTO', firstName: 'Jean Hery', usualName: 'Hery' }]);
  assert.equal(n.get('RAKOTO Jean Hery'), 'Hery');
});

import { studentsCsv, accessSlips, filterStudents } from '../src/rules/studentList.js';
test('liste des élèves : filtre, export complet, codes d\'accès sans doublon', () => {
  const mere = { name: 'Mme Rakoto Voahangy', relation: 'Mère', phone: '+261 34 12 345 67', email: 'voahangy@exemple.mg', payer: true, whatsapp: true };
  const list = [
    { lastName: 'RAKOTO', firstName: 'Éléa', cls: '6e', nationalities: ['MG'], guardians: [mere], documents: [], photo: 'data:x' },
    { lastName: 'RAKOTO', firstName: 'Toky', cls: '5e', nationalities: ['MG', 'FR'], guardians: [mere, { name: 'M. Rakoto', relation: 'Père', phone: '+261 32 11 222 33' }], documents: [] },
  ];
  assert.equal(filterStudents(list, { cls: '5e' }).length, 1);
  assert.equal(filterStudents(list, { query: 'éléa' }).length, 1);
  const out = studentsCsv(list, 'Liste');
  assert.match(out, /Nationalité\(s\)/);
  assert.match(out, /5e;RAKOTO;Toky;Toky;;;;Malgache, Française/);
  assert.match(out, /Mme Rakoto Voahangy;Mère;\+261 34 12 345 67;voahangy@exemple.mg;oui/); // règle les frais (plus de colonne WhatsApp)
  const slips = accessSlips(list);
  assert.equal(slips.length, 2); // la mère a un seul accès pour ses deux enfants
  assert.equal(slips.find((s) => s.name === mere.name).children.length, 2);
});

import { verificationCode, decisionErrors, nextActions } from '../src/rules/signatures.js';
test('signature des documents : Direction seule, motif du refus, code de vérification', () => {
  assert.match(verificationCode('s1'), /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  assert.notEqual(verificationCode('s1'), verificationCode('s2'));
  assert.deepEqual(decisionErrors({ role: 'DIRECTION', status: 'SIGNEE', signature: 'data:x' }), []);
  assert.equal(decisionErrors({ role: 'BUREAU', status: 'SIGNEE', signature: 'data:x' }).length, 1);
  assert.equal(decisionErrors({ role: 'DIRECTION', status: 'SIGNEE' }).length, 1);
  assert.equal(decisionErrors({ role: 'DIRECTION', status: 'REFUSEE', note: ' ' }).length, 1);
  assert.deepEqual(nextActions({ status: 'SIGNEE', delivery: 'EMAIL' }), ['EMAIL', 'PRINT']);
  assert.deepEqual(nextActions({ status: 'DEMANDEE' }), []);
});

import { receives, recipientCount, audienceLabel, announcementErrors, classInScope } from '../src/rules/announcements.js';
test('annonces : filtres par rôle, site, cycle, niveau, classe', () => {
  const pop = {
    TMV: { classes: { '6e': 20, '1re STMG': 8, 'Terminale STMG': 6 }, teachers: { all: 10, byClass: { 'Terminale STMG': 7 } }, staff: 3 },
    TNR: { classes: { '6e': 25, 'Terminale STMG': 9 }, teachers: { all: 12, byClass: {} }, staff: 2 },
  };
  const all = { roles: ['PARENT', 'ELEVE', 'PROFESSEUR', 'PERSONNEL'], site: 'ALL', scope: 'ALL', values: [] };
  assert.deepEqual(recipientCount(all, pop), { students: 68, families: 68, teachers: 22, staff: 5 });
  const parentsTle = { roles: ['PARENT'], site: 'TMV', scope: 'LEVEL', values: ['Terminale'] };
  assert.deepEqual(recipientCount(parentsTle, pop), { students: 0, families: 6, teachers: 0, staff: 0 });
  assert.equal(recipientCount({ roles: ['ELEVE'], site: 'ALL', scope: 'CYCLE', values: ['LYCEE'] }, pop).students, 23);
  assert.ok(classInScope('1re STMG', { scope: 'LEVEL', values: ['1re'] }));
  assert.ok(receives({ audience: parentsTle }, { role: 'PARENT', site: 'TMV', classes: ['5e', 'Terminale STMG'] }));
  assert.ok(!receives({ audience: parentsTle }, { role: 'PARENT', site: 'TNR', classes: ['Terminale STMG'] }));
  assert.ok(!receives({ audience: parentsTle }, { role: 'ELEVE', site: 'TMV', classes: ['Terminale STMG'] }));
  assert.ok(!receives({ audience: { ...parentsTle, roles: ['PERSONNEL'] } }, { role: 'PERSONNEL', site: 'TMV' }));
  assert.equal(audienceLabel(parentsTle, { TMV: 'Tamatave' }), 'Parents · Tamatave · niveau Terminale');
  const base = { title: 'Sortie', text: 'Jeudi', photos: [], audience: { roles: ['PARENT'], site: 'TMV', scope: 'CLASS', values: ['1re STMG'] } };
  assert.equal(announcementErrors(base, { role: 'ENSEIGNANT' }).length, 1); // aucun droit de rédaction pour les professeurs
  assert.equal(receives({ ...base, status: 'EN_ATTENTE' }, { role: 'PARENT', site: 'TMV', classes: ['1re STMG'] }), false); // jamais diffusée avant validation
  assert.deepEqual(announcementErrors({ ...base, audience: all }, { role: 'DIRECTION' }), []);
  assert.equal(announcementErrors({ ...base, audience: { ...base.audience, scope: 'LEVEL', values: [] } }).length, 1);
});

import { campaignOpen } from '../src/rules/enrollment.js';
test('campagne de pré-inscription : ouverte entre les dates de la Direction', () => {
  const c = { opens: '2027-05-03', closes: '2027-07-16' };
  assert.ok(!campaignOpen(c, '2027-05-02'));
  assert.ok(campaignOpen(c, '2027-05-03'));
  assert.ok(campaignOpen(c, '2027-07-16'));
  assert.ok(!campaignOpen(c, '2027-07-17'));
  assert.ok(!campaignOpen({}, '2027-06-01'));
});

import { averagesRows } from '../src/rules/gradeSheet.js';

test('export Excel en couleurs : rouge sous 10, classeur valide', () => {
  const subjects = [{ id: 'FR', label: 'Français', short: 'Fra', inAverage: true, coef: 1 }];
  const sheet = { rows: [{ name: 'RABE Hery', avgs: { FR: 8.5 }, general: 8.5, rank: 1 }], stats: { FR: { avg: 8.5, min: 8.5, max: 8.5 } }, general: { avg: 8.5, min: 8.5, max: 8.5 } };
  const { rows } = averagesRows({ title: 'Grille', subjects, sheet });
  const line = rows.find((r) => r[0]?.v === 'RABE Hery');
  assert.deepEqual(line[1], { v: 8.5, s: 'red' });
  assert.equal(line[2].s, 'avgRed');
  const bytes = buildXlsx([{ name: 'Moyennes', rows }]);
  assert.deepEqual([...bytes.slice(0, 4)], [0x50, 0x4b, 0x03, 0x04]); // archive zip
  const text = new TextDecoder().decode(bytes);
  assert.match(text, /xl\/worksheets\/sheet1\.xml/);
  assert.match(text, /<c r="B\d+" s="5"><v>8.5<\/v><\/c>/); // style « red »
});

import { saveText, submit, validate, sendBack, onBulletin } from '../src/rules/generalAppreciation.js';
test('appréciation générale : saisie par le secrétariat, validée par la Direction', () => {
  let e = saveText({}, 'Bon trimestre, continuez ainsi.', 'BUREAU');
  assert.equal(e.status, 'BROUILLON');
  assert.equal(onBulletin(e), ''); // pas encore sur le bulletin
  e = submit(e, 'BUREAU');
  assert.equal(e.status, 'A_VALIDER');
  assert.throws(() => validate(e, 'BUREAU'));
  assert.throws(() => sendBack(e, 'DIRECTION', ' '));
  e = sendBack(e, 'DIRECTION', 'Ajouter un mot sur les absences.');
  assert.equal(e.status, 'A_REVOIR');
  e = submit(saveText(e, 'Bon trimestre ; attention aux absences.', 'BUREAU'), 'BUREAU');
  e = validate(e, 'DIRECTION', 'Bon trimestre ; attention aux absences répétées.');
  assert.equal(onBulletin(e), 'Bon trimestre ; attention aux absences répétées.');
  assert.equal(saveText(e, 'Modifié après validation.', 'BUREAU').status, 'BROUILLON'); // à revalider
  assert.equal(saveText({ status: 'A_VALIDER', text: 'a' }, 'b', 'DIRECTION').status, 'A_VALIDER');
  assert.equal(validate(saveText({}, 'Excellent.', 'DIRECTION'), 'DIRECTION').status, 'VALIDEE');
  assert.throws(() => saveText({}, 'x', 'ENSEIGNANT'));
});

import { pickupStatus, pickupUntil, familyMessage } from '../src/rules/bulletinPickup.js';
test('retrait des bulletins : disponibles du …, délai, rappel, archivage', () => {
  const w = { from: '2026-12-14', days: 14 };
  assert.equal(pickupUntil(w), '2026-12-27');
  assert.equal(pickupStatus('2026-12-10', w), 'A_VENIR');
  assert.equal(pickupStatus('2026-12-14', w), 'A_RETIRER');
  assert.equal(pickupStatus('2026-12-24', w), 'RAPPEL');
  assert.equal(pickupStatus('2026-12-28', w), 'ARCHIVE');
  assert.equal(pickupStatus('2026-12-28', w, { given: true }), 'REMIS');
  assert.equal(pickupStatus('2026-12-15', w, { blocked: true }), 'BLOQUE');
  assert.match(familyMessage('BLOQUE', w, '1er trimestre'), /régularisation/);
  assert.match(familyMessage('A_RETIRER', w, '1er trimestre'), /jusqu'au 27\/12\/2026/);
});

import { trackSteps, defaultTracks, addTrack, closeTrack, trackProgress } from '../src/rules/orientation.js';
test('orientation : pistes par pays, France en plan B, clôture avec motif', () => {
  assert.equal(trackSteps('FRANCE', ['MG']).length, 4); // Parcoursup + Campus France + visa
  assert.equal(trackSteps('FRANCE', ['FR']).length, 2);
  let t = defaultTracks();
  assert.equal(t[0].dest, 'FRANCE');
  t = addTrack(t, 'CANADA');
  assert.equal(addTrack(t, 'CANADA').length, 2); // pas deux fois la même piste ouverte
  assert.throws(() => closeTrack(t[0], ' ', '2026-10-17'));
  const closed = closeTrack(t[0], 'Ne part pas en France', '2026-10-17');
  assert.equal(closed.closed.reason, 'Ne part pas en France');
  assert.deepEqual(trackProgress({ dest: 'CANADA', done: { dossier: true } }, ['MG']), { done: 1, total: 4 });
});

import { agendaItems, toIcs } from '../src/rules/agenda.js';
test('agendas : cours, événements, devoirs ; export iCalendar', () => {
  const items = agendaItems({
    sessions: [{ id: 's1', date: '2026-10-13', start: '07:00', end: '09:00', cls: '1re STMG', subject: 'Management', room: 'Salle 12' }],
    events: [{ id: 'e1', date: '2026-10-24', allDay: true, end: '2026-11-02', title: 'Vacances', classes: [] }, { id: 'e2', date: '2026-10-16', start: '15:30', end: '16:30', title: 'Conseil péda', classes: [], staffOnly: true }],
    homework: [{ id: 'h1', cls: '1re STMG', subject: 'Maths', todo: 'Ex. 12', due: '2026-10-15' }, { id: 'h2', cls: '5e', subject: 'HG', todo: 'Leçon', due: '2026-10-16' }],
    cls: '1re STMG',
  });
  assert.deepEqual(items.map((i) => i.agenda), ['COURS', 'DEVOIRS', 'ECOLE']); // conseil péda réservé au personnel
  const ics = toIcs(items, 'Chateaubriand — 1re STMG');
  assert.match(ics, /DTSTART;TZID=Indian\/Antananarivo:20261013T070000/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261024\r\nDTEND;VALUE=DATE:20261103/);
  assert.match(ics, /SUMMARY:Maths \(1re STMG\) : Ex. 12/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length, 3);
});

import { toTransactions, treasuryKpis, monthlyFlows, byCategory, expenseErrors } from '../src/rules/treasury.js';
test('trésorerie : transactions unifiées, trésorerie nette, reste à recouvrer, dépenses engagées', () => {
  const tx = toTransactions({
    cash: [{ id: 1, dir: 'IN', amount: 1_000_000, date: '2026-10-02' }, { id: 2, dir: 'OUT', nature: 'Dépense de fonctionnement', amount: 50_000, date: '2026-10-03' }, { id: 3, dir: 'OUT', nature: 'Dépôt en banque', amount: 500_000, date: '2026-10-04' }],
    expenses: [{ id: 'a', category: 'Loyer', amount: 400_000, status: 'PAYE', date: '2026-10-05' }, { id: 'b', category: 'Électricité et eau', amount: 70_000, status: 'EN_ATTENTE', due: '2026-10-20' }, { id: 'c', category: 'Autre', amount: 9, status: 'ANNULE' }],
    payroll: [{ staffId: 'p1', amount: 300_000, paid: null, due: '2026-10-30' }],
    dues: [{ id: 'f1', amount: 420_000, due: '2026-10-05' }],
  });
  assert.deepEqual(treasuryKpis(tx, 100_000), { net: 650_000, toCollect: 420_000, committed: 370_000 });
  assert.deepEqual(monthlyFlows(tx, ['2026-09', '2026-10']), [{ month: '2026-09', in: 0, out: 0 }, { month: '2026-10', in: 1_000_000, out: 450_000 }]);
  assert.deepEqual(byCategory(tx, '2026-10-01', '2026-10-31')[0], ['Loyer', 400_000]);
  assert.deepEqual(expenseErrors({ label: 'Encre', amount: 85_000, category: 'Fournitures', status: 'PAYE', date: '2026-10-13' }), []);
  assert.equal(expenseErrors({ label: 'Loyer', amount: 2_500_000, category: 'Loyer', status: 'PAYE', date: '2026-10-05' }).length, 1); // photo
  assert.equal(expenseErrors({ label: 'x', amount: 12.5, category: 'Autre', status: 'EN_ATTENTE' }).length, 2);
});

import { menuFor } from '../src/rules/familyMenu.js';
test('portail des familles : menu selon la classe de l\'enfant', () => {
  assert.deepEqual(menuFor({ cls: 'Terminale STMG' }), { stages: false, orientation: true, reenrol: false });
  assert.deepEqual(menuFor({ cls: '5e' }), { stages: false, orientation: false, reenrol: true });
  assert.deepEqual(menuFor({ cls: '3e' }), { stages: true, orientation: true, reenrol: true });
  assert.equal(menuFor({ cls: '1re STMG' }, { hasInternships: true }).stages, true); // stage de 2de passé
});

import { searchCatalog, availability, reserve, canReserve, expiredReservations } from '../src/rules/library.js';
test('bibliothèque : catalogue pour tous, recherche livres et manuels, réservation élèves et professeurs', () => {
  const books = [
    { id: 'k1', type: 'ROMAN', title: 'L\'Étranger', author: 'Albert Camus', editor: 'Gallimard', copies: [{ code: 'ROM-0001' }, { code: 'ROM-0002' }] },
    { id: 'k2', type: 'ANNALES', title: 'Annabac — Philosophie', author: '', editor: 'Hatier', copies: [{ code: 'ANN-0001' }] },
  ];
  const manuals = [{ id: 'm1', title: 'Mathématiques 6e', subject: 'Mathématiques', levels: ['6e'], category: 'MANUEL', editor: 'Hachette' }];
  assert.deepEqual(searchCatalog('etranger', books, manuals).map((r) => r.id), ['k1']); // sans accent
  assert.deepEqual(searchCatalog('camus', books, manuals).map((r) => r.id), ['k1']);
  assert.deepEqual(searchCatalog('maths 6e', books, manuals).map((r) => r.id), []);
  assert.deepEqual(searchCatalog('mathématiques 6e', books, manuals).map((r) => r.source), ['MANUEL']);
  assert.equal(searchCatalog('', books, manuals, { type: 'ANNALES' }).length, 1);
  const loans = [{ code: 'ANN-0001', due: '2026-10-28' }];
  assert.deepEqual(availability(books[1], loans), { total: 1, available: 0, nextReturn: '2026-10-28' });
  assert.ok(!canReserve('PARENT'));
  assert.ok(reserve(books[0], { who: 'P', kind: 'PARENT', date: '2026-10-14' }, { loans, reservations: [], today: '2026-10-13' }).error);
  const r1 = reserve(books[0], { who: 'Aina', kind: 'ELEVE', date: '2026-10-15' }, { loans, reservations: [], today: '2026-10-13' }).reservation;
  assert.equal(r1.status, 'A_RETIRER');
  assert.equal(r1.holdUntil, '2026-10-17');
  assert.ok(reserve(books[0], { who: 'Aina', kind: 'ELEVE', date: '2026-10-16' }, { loans, reservations: [r1], today: '2026-10-13' }).error); // déjà réservé
  const r2 = reserve(books[1], { who: 'M. Tojo', kind: 'PROF', date: '2026-10-13' }, { loans, reservations: [], today: '2026-10-13' }).reservation;
  assert.equal(r2.status, 'ATTENTE'); assert.equal(r2.rank, 1);
  assert.ok(reserve(books[0], { who: 'X', kind: 'ELEVE', date: '2026-10-12' }, { loans, reservations: [], today: '2026-10-13' }).error);
  assert.ok(reserve(books[0], { who: 'X', kind: 'ELEVE', date: '2026-12-31' }, { loans, reservations: [], today: '2026-10-13' }).error);
  assert.deepEqual(expiredReservations([r1], '2026-10-18').map((r) => r.id), [r1.id]);
});

import { plannedSessions, teacherHours, absenceErrors, sessionsToSupervise, slotHours } from '../src/rules/teachingHours.js';
test('volume horaire des professeurs : prévu, fait, absences avec ou sans travail laissé', () => {
  const slots = [{ id: 's1', teacherId: 'p1', cls: '1re STMG', subject: 'Management', weekday: 1, start: '07:00', end: '09:00' },
    { id: 's2', teacherId: 'p1', cls: 'Terminale STMG', subject: 'Droit', weekday: 3, start: '13:30', end: '15:00' }];
  assert.equal(slotHours(slots[1]), 1.5);
  // du lundi 19 au vendredi 30 octobre 2026 : vacances à partir du 24 → une seule semaine de cours
  assert.equal(plannedSessions(slots, '2026-10-19', '2026-10-30', EXAMPLE_SETTINGS).length, 2);
  const absences = [{ teacherId: 'p1', date: '2026-10-07', slotIds: ['s2'], work: 'AUCUN' }];
  const h = teacherHours('p1', slots, absences, { from: '2026-10-05', to: '2026-10-23', today: '2026-10-13', settings: EXAMPLE_SETTINGS });
  assert.equal(h.planned, 10.5);        // 3 semaines × 3,5 h
  assert.equal(h.plannedToDate, 5.5);   // 5, 7 et 12 octobre
  assert.equal(h.absent, 1.5);
  assert.equal(h.absentNoWork, 1.5);
  assert.equal(h.done, 4);
  assert.equal(h.remaining, 5);         // 14, 19 et 21 octobre
  assert.deepEqual(h.byClass['Terminale STMG — Droit'], { planned: 4.5, done: 0, absent: 1.5 });
  const base = { teacherId: 'p1', date: '2026-10-20', slotIds: ['s1'], reason: 'Formation', work: 'DEVOIR', workText: 'Exercices p. 40' };
  assert.deepEqual(absenceErrors(base), []);
  assert.equal(absenceErrors({ ...base, workText: '' }).length, 1);
  assert.deepEqual(absenceErrors({ ...base, work: 'AUCUN', workText: '' }), []); // possible, mais signalé
  assert.equal(sessionsToSupervise([base], slots, '2026-10-13')[0].slot.start, '07:00');
});

import { dueSoonLoans, takeGame, returnGame, gameStats, gameIncidents, gamesOut } from '../src/rules/library.js';
test('bibliothèque : rappel 3 jours avant le retour ; jeux de société (sorties, incidents, plus joués)', () => {
  const loans = [{ code: 'A', due: '2026-10-15' }, { code: 'B', due: '2026-10-20' }, { code: 'C', due: '2026-10-12' }, { code: 'D', due: null }];
  assert.deepEqual(dueSoonLoans(loans, '2026-10-13').map((l) => l.code), ['A']);
  const game = { id: 'g1', name: 'Échecs', copies: 1 };
  const first = takeGame(game, [], { cls: '3e', who: 'Hasina', at: '2026-10-13T12:05' }).entry;
  assert.ok(takeGame(game, [first], { cls: '4e', who: 'Fy', at: '2026-10-13T12:06' }).error); // déjà sorti
  assert.equal(gamesOut('g1', [first]).length, 1);
  assert.ok(returnGame(first, { at: '2026-10-13T12:50', complete: false, note: ' ' }).error);
  const back = returnGame(first, { at: '2026-10-13T12:50', complete: false, note: 'Il manque un pion' }).entry;
  assert.equal(gameIncidents([back]).length, 1);
  assert.deepEqual(gameStats([back], [game, { id: 'g2' }], '2026-10-01', '2026-10-31').map((x) => x.count), [1, 0]);
});

import { grantNoWork, latenessBalance } from '../src/rules/teachingHours.js';
test('absences longues dispensées par la Direction, retards cumulés à rattraper', () => {
  const a = { teacherId: 'p1', date: '2026-10-22', slotIds: ['s1'], reason: 'Maladie (5 jours)', work: 'AUCUN' };
  assert.ok(grantNoWork(a, 'BUREAU').error);
  assert.equal(grantNoWork(a, 'DIRECTION').absence.work, 'NON_REQUIS');
  assert.ok(absenceErrors({ ...a, work: 'NON_REQUIS', declaredRole: 'ENSEIGNANT' }).length === 1);
  assert.deepEqual(absenceErrors({ ...a, work: 'NON_REQUIS', declaredRole: 'DIRECTION' }), []);
  const late = [5, 10, 15, 5, 10, 20].map((minutes, i) => ({ teacherId: 'p1', minutes, date: `2026-10-0${i + 1}` }));
  assert.deepEqual(latenessBalance('p1', late), { minutes: 65, owed: 1, madeUp: 0, toMakeUp: 1, beforeNext: 55 });
  assert.equal(latenessBalance('p1', late, [{ teacherId: 'p1', hours: 1 }]).toMakeUp, 0);
});

import { forOf, isProtected, visibleFor, suggestionErrors, answerSuggestion } from '../src/rules/resources.js';
test('documents par public, ressources de l\'équipe protégées, boîte à idées', () => {
  const list = [
    { id: 'reglement', for: ['ELEVES', 'PARENTS'] }, { id: 'charte', for: ['ELEVES', 'PARENTS', 'PROFS'] },
    { id: 'cahier', for: ['PROFS'] }, { id: 'ancienne', audience: 'PERSONNEL' },
  ];
  assert.deepEqual(visibleFor(list, 'PARENT').map((r) => r.id), ['reglement', 'charte']);
  assert.deepEqual(visibleFor(list, 'ENSEIGNANT').map((r) => r.id), ['charte', 'cahier', 'ancienne']);
  assert.equal(visibleFor(list, 'BUREAU').length, 4);
  assert.deepEqual(forOf(list[3]), ['PROFS', 'PERSONNEL']);
  assert.ok(isProtected(list[2]) && !isProtected(list[1]));
  assert.equal(suggestionErrors({ category: 'METHODOLOGIE', text: 'Court' }).length, 1);
  assert.deepEqual(suggestionErrors({ category: 'METHODOLOGIE', text: 'Partager nos fiches méthode entre collègues' }), []);
  const s = { id: 'x', text: 'Une salle informatique ouverte le midi', status: 'NOUVELLE' };
  assert.ok(answerSuggestion(s, { role: 'BUREAU', status: 'RETENUE' }).error);
  assert.ok(answerSuggestion(s, { role: 'DIRECTION', status: 'NON_RETENUE', answer: ' ' }).error);
  assert.equal(answerSuggestion(s, { role: 'DIRECTION', status: 'RETENUE' }).suggestion.status, 'RETENUE');
});

import { changeErrors, changeNotice, applyChanges } from '../src/rules/timetableChanges.js';
import { isMinor, leaveErrors } from '../src/rules/earlyLeave.js';
test('changements d\'emploi du temps annoncés ; sorties anticipées des mineurs', () => {
  const base = { cls: '1re STMG', subject: 'Management', date: '2026-10-20', start: '07:00', end: '09:00' };
  assert.deepEqual(changeErrors({ ...base, type: 'ANNULE' }), []);
  assert.equal(changeErrors({ ...base, type: 'DEPLACE' }).length, 1);
  const moved = { ...base, id: 'c1', type: 'DEPLACE', newDate: '2026-10-22', newStart: '13:30', newEnd: '15:30', room: 'Salle 8' };
  assert.match(changeNotice(moved, (d) => d).text, /déplacé au 2026-10-22, de 13h30 à 15h30, Salle 8/);
  const sessions = [{ id: 's', ...base, room: 'Salle 12' }, { id: 't', ...base, date: '2026-10-21' }];
  const out = applyChanges(sessions, [moved, { ...base, id: 'c2', type: 'ANNULE', date: '2026-10-21' }, { ...base, id: 'c3', type: 'AJOUT', date: '2026-10-24', start: '08:00', end: '10:00' }]);
  assert.deepEqual(out.map((s) => [s.date, s.status ?? '']), [['2026-10-22', 'DEPLACE'], ['2026-10-21', 'ANNULE'], ['2026-10-24', 'AJOUT']]);
  assert.ok(isMinor('2009-10-18', '2026-10-17'));
  assert.ok(!isMinor('2008-10-17', '2026-10-17'));
  assert.ok(isMinor(null, '2026-10-17'));
  assert.equal(leaveErrors({ minor: true, reason: 'Malaise', parentCalled: true }).length, 1); // pas parti seul, même en moto
  assert.equal(leaveErrors({ minor: true, reason: 'Malaise', parentCalled: true, pickedUpBy: 'M. Rabe', relation: 'Oncle' }).length, 1); // confirmation du parent
  assert.deepEqual(leaveErrors({ minor: true, reason: 'Malaise', parentCalled: true, pickedUpBy: 'M. Rabe', relation: 'Oncle', guardianConfirmed: true }), []);
  assert.deepEqual(leaveErrors({ minor: false, reason: 'Rendez-vous', parentCalled: true }), []); // majeur : peut partir seul
});

import { careErrors, frequentVisitors, parentNotice, recentDose } from '../src/rules/care.js';
import { inventoryAlerts, reportBroken, resolveBroken, addPurchase, consume, usable } from '../src/rules/inventory.js';

test('soins : Doliprane refusé si allergie, si déjà donné il y a moins de 6 h, ou sans stock', () => {
  const visits = [{ student: 'A', at: '2026-10-13T08:30', paracetamol: true }];
  const v = { student: 'A', reason: 'Mal de tête', outcome: 'REPOS', paracetamol: true, dose: '1 cp', at: '2026-10-13T11:00' };
  assert.match(careErrors(v, { visits }).join(), /6 heures/);
  assert.equal(recentDose(visits, 'A', '2026-10-13T15:00'), undefined);
  assert.match(careErrors({ ...v, at: '2026-10-13T15:00' }, { visits, allergies: 'Paracétamol' }).join(), /Allergie/);
  assert.match(careErrors({ ...v, at: '2026-10-13T15:00' }, { visits, stock: 0 }).join(), /stock/);
  assert.deepEqual(careErrors({ ...v, at: '2026-10-13T15:00' }, { visits, allergies: 'Arachides', stock: 5 }), []);
  assert.deepEqual(careErrors({ ...v, paracetamol: false }, { visits }), []);
});

test('passeport : 3 retards = une colle, ardoise remise à zéro chaque trimestre', async () => {
  const { passport } = await import('../src/rules/discipline.js');
  const att = ['2026-11-10', '2026-11-12', '2026-11-20', '2026-12-01', '2026-12-03'].map((date) => ({ student: 'A', kind: 'RETARD', date }));
  const t2 = passport('A', { attendance: att, forgets: [], colles: [] }, { today: '2026-12-10' });
  assert.equal(t2.lates, 2); assert.equal(t2.latesInCycle, 2);
  assert.equal(t2.toGive.length, 1); assert.equal(t2.toGive[0].term, 'T1'); assert.match(t2.toGive[0].reason, /3 retards du 1er trimestre \(10\/11, 12\/11, 20\/11\)/);
  const paper = passport('A', { attendance: [{ student: 'A', kind: 'RETARD', date: '', term: 'T1' }, ...att], forgets: [], colles: [{ student: 'A', kind: 'COLLE', cause: 'RETARDS', term: 'T1', hours: 1, date: '2026-12-09' }] }, { today: '2026-12-10' });
  assert.equal(paper.toGive.length, 0);
  const t1 = passport('A', { attendance: att, forgets: [], colles: [] }, { today: '2026-11-25' });
  assert.equal(t1.toGive.length, 1); assert.equal(t1.toGive[0].term, 'T1');
  const done = passport('A', { attendance: att, forgets: [], colles: [{ student: 'A', kind: 'COLLE', cause: 'RETARDS', term: 'T1', hours: 1, date: '2026-11-21' }] }, { today: '2026-11-25' });
  assert.equal(done.toGive.length, 0);
});

test('spécialité seulement en 1re et Terminale générales : liste des classes et notes reprises', async () => {
  const { buildRoster } = await import('../src/online/roster.js');
  const { fixSpecialtyKeys } = await import('../src/rules/carnetSpecialty.js');
  const r = buildRoster({ students: [{ cls: '5e', lastName: 'A', firstName: 'B' }, { cls: 'Terminale Générale', lastName: 'C', firstName: 'D' }],
    fiches: { t: { services: [{ subject: 'Spécialité Physique-Chimie', classes: ['5e', 'Terminale Générale'] }, { subject: 'Physique-Chimie', classes: ['4e'] }] } }, teachers: [{ id: 't', name: 'M. X' }] });
  assert.equal(r.services.t.length, 2);
  assert.ok(r.services.t.some((s) => s.subject === 'Physique-Chimie' && s.classes.includes('5e')));
  assert.ok(!r.services.t.some((s) => s.subject.startsWith('Spécialité') && s.classes.includes('5e')));
  const c = fixSpecialtyKeys({ evaluations: { '5e|Spécialité Physique-Chimie': [{ id: 'e1' }], 'Terminale Générale|Spécialité Physique-Chimie': [{ id: 'e2' }] }, flags: { '5e|Spécialité Physique-Chimie:A B': { ids: ['X'] } } });
  assert.deepEqual(Object.keys(c.evaluations).sort(), ['5e|Physique-Chimie', 'Terminale Générale|Spécialité Physique-Chimie']);
  assert.ok(c.flags['5e|Physique-Chimie:A B']);
});

test('emploi du temps : matière du cours à une heure donnée', async () => {
  const { subjectAt } = await import('../src/rules/studentLife.js');
  const tt = [{ cls: '4e', weekday: 3, start: '14:00', end: '15:00', subject: 'Chinois' }, { cls: '4e', weekday: 3, start: '15:00', end: '16:00', subject: 'Maths' }];
  assert.equal(subjectAt(tt, '4e', '2026-12-09', '14:30'), 'Chinois');
  assert.equal(subjectAt(tt, '4e', '2026-12-09', '15:00'), 'Maths');
  assert.equal(subjectAt(tt, '4e', '2026-12-09', '17:00'), '');
  assert.equal(subjectAt(tt, '3e', '2026-12-09', '14:30'), '');
});

test('soins : élèves passés 3 fois dans le mois, message aux parents', () => {
  const visits = ['2026-10-02', '2026-10-07', '2026-10-12', '2026-09-30'].map((d) => ({ student: 'A', at: `${d}T10:00` }));
  assert.deepEqual(frequentVisitors(visits, '2026-10'), [{ student: 'A', count: 3 }]);
  assert.deepEqual(frequentVisitors(visits.slice(1), '2026-10'), []);
  const m = parentNotice({ at: '2026-10-13T10:15', reason: 'Mal de tête', paracetamol: true, dose: '1 comprimé 500 mg', outcome: 'REPOS' }, 'Aina');
  assert.match(m, /Aina .* 10h15 : mal de tête\. Un Doliprane lui a été donné \(1 comprimé 500 mg\)/);
  const y = parentNotice({ at: '2026-12-09T14:30', reason: 'Autre', detail: 'yeux qui piquent', lesson: 'chinois', outcome: 'REPOS' }, 'Mialy', { sex: 'F', today: '2026-12-10' });
  assert.equal(y, 'Mialy est passée au secrétariat hier à 14h30, pendant le cours de chinois : yeux qui piquent. Aucun médicament ne lui a été donné. Suite : repos puis retour en classe. Pensez à lui demander comment elle se sent.');
  assert.match(parentNotice({ at: '2026-12-07T09:00', reason: 'Fièvre', outcome: 'CLASSE' }, 'Aina', { sex: 'M', today: '2026-12-10' }), /^Aina est passé au secrétariat le lundi 7 décembre à 09h00 : fièvre\..* comment il se sent\.$/);
});

test('inventaire : casse, réparation, achat avec facture, stock et péremption', () => {
  let t = { id: 't', name: 'Table double', qty: 10, broken: 0, min: 8 };
  t = reportBroken(t, 2, 'pied cassé', 'Mme Hanta', 'x');
  assert.equal(usable(t), 8);
  assert.throws(() => reportBroken(t, 9, 'x', 'y', 'z'), /Seulement 8/);
  assert.equal(inventoryAlerts([t], '2026-10-13').length, 2);
  t = resolveBroken(t, 1, 'REPARE', 'y', 'z'); assert.deepEqual([t.qty, t.broken], [10, 1]);
  t = resolveBroken(t, 1, 'JETE', 'y', 'z'); assert.deepEqual([t.qty, t.broken], [9, 0]);
  t = addPurchase(t, { n: 3, supplier: 'Menuiserie', price: 150000, invoice: { kind: 'pdf' } }, 'y', 'z');
  assert.deepEqual([t.qty, t.invoices.length], [12, 1]);
  assert.deepEqual(inventoryAlerts([t], '2026-10-13'), []);
  const d = { id: 'd', name: 'Doliprane', qty: 1, broken: 0, expires: '2026-11-01' };
  assert.equal(inventoryAlerts([d], '2026-10-13')[0].kind, 'PEREMPTION');
  assert.equal(inventoryAlerts([d], '2026-11-02')[0].kind, 'PERIME');
  assert.equal(consume(d, 1, 'y', 'z').qty, 0);
  assert.throws(() => consume({ ...d, qty: 0 }, 1, 'y', 'z'));
});

import { agendasFor, closuresAsEvents, isExamClass } from '../src/rules/agenda.js';
import { manualBalance } from '../src/rules/manuals.js';
test('agendas : école pour tous, classes d\'examen, équipe réservée au personnel', () => {
  const events = [
    ...closuresAsEvents([{ id: 'f1', kind: 'FERIE', label: 'Toussaint', start: '2026-11-01', end: '2026-11-01' }]),
    { id: 'x', agenda: 'EXAMENS', date: '2027-01-12', allDay: true, title: 'Brevet blanc', classes: ['3e'] },
    { id: 'y', agenda: 'EQUIPE', date: '2026-11-27', allDay: true, title: 'Arrêt des notes', classes: [] },
  ];
  const titles = (o) => agendaItems({ events, ...o }).map((i) => i.title);
  assert.deepEqual(titles({ cls: '5e' }), ['Jour férié — Toussaint']);
  assert.deepEqual(titles({ cls: '3e' }), ['Jour férié — Toussaint', 'Brevet blanc']);
  assert.deepEqual(titles({ cls: '1re STMG' }), ['Jour férié — Toussaint']); // brevet : 3e seulement
  assert.deepEqual(titles({ staff: true }), ['Jour férié — Toussaint', 'Arrêt des notes', 'Brevet blanc']);
  assert.deepEqual(agendasFor({ staff: false, cls: '4e' }), ['COURS', 'ECOLE', 'DEVOIRS']);
  assert.deepEqual(agendasFor({ staff: false, cls: 'Terminale STMG' }), ['COURS', 'ECOLE', 'EXAMENS', 'DEVOIRS']);
  assert.ok(isExamClass('1re Générale') && !isExamClass('2de'));
});

test('inventaire des manuels : effectif, en prêt, abîmés, perdus, à commander', () => {
  const m = { id: 'm', title: 'Maths', levels: ['5e'], returnable: true, stock: { NEUF: 1, BON: 2, USE: 0, DECHIRE: 2 } };
  const loans = [{ manualId: 'm', student: 'a' }, { manualId: 'm', student: 'b' }, { manualId: 'm', student: 'c', stateIn: 'PERDU' }];
  const b = manualBalance(m, loans, 10);
  assert.deepEqual([b.total, b.lent, b.goodInStock, b.damaged, b.lost, b.missing], [7, 2, 3, 2, 1, 5]);
  const c = { id: 'c', title: 'Cahier', levels: ['5e'], returnable: false, stock: { NEUF: 3 } };
  assert.equal(manualBalance(c, [{ manualId: 'c', sold: true }], 10).missing, 6);
  assert.equal(manualBalance(c, [], null).missing, null);
});

import { EXAMS, examResult, bacProjection, examsForClass, mention, decision, partMark, suggestedCoef } from '../src/rules/mockExam.js';
test('examens blancs : candidats libres, coefficients sur 100, sciences du brevet (2 meilleures sur 3)', () => {
  const sum = (k) => EXAMS[k].parts.reduce((t, p) => t + p.coef, 0);
  assert.equal(sum('PREMIERE_G') + sum('BAC_G'), 100);
  assert.equal(sum('PREMIERE_STMG') + sum('BAC_STMG'), 100);
  assert.equal(sum('DNB'), 10);
  const sci = EXAMS.DNB.parts.find((p) => p.id === 'SCI');
  assert.equal(partMark(sci, { PC: 8, SVT: 14, TECH: 12 }), 13); // PC écartée
  assert.equal(partMark(sci, { PC: 8 }), null);
  const r = examResult(EXAMS.DNB.parts, { FR: 12, MA: 10, HG: 14, EMC: 14, PC: 8, SVT: 14, TECH: 12, ANG: 16 });
  assert.deepEqual([r.points, r.average, r.complete], [130, 13, true]);
  assert.equal(examResult(EXAMS.DNB.parts, { FR: 12, MA: 'ABS', HG: 14, EMC: 14, PC: 8, SVT: 14, TECH: 'ABS', ANG: 16 }).average, 10.6); // absent compté 0 ; sciences : 14 et 8 (techno absent : 0)
  assert.equal(mention(13), 'Assez bien');
  assert.deepEqual([decision(9, 'BAC_G'), decision(9, 'DNB'), decision(7.9, 'BAC_G')], ['Second groupe', 'Non admis', 'Non admis']);
  assert.deepEqual([examsForClass('3e'), examsForClass('1re STMG'), examsForClass('1re Générale'), examsForClass('Terminale STMG'), examsForClass('2de')], [['DNB'], ['PREMIERE_STMG'], ['PREMIERE_G'], ['BAC_STMG'], []]);
  assert.equal(suggestedCoef([{ coef: 2 }, { coef: 1 }]), 3);
});

test('projection au bac : notes officielles de 1re + bac blanc, sans contrôle continu', () => {
  const official = { FR_E: 10, FR_O: 13, MA_EA: 12, SGN: 11, HG: 12, EMC: 12, MA: 9, LVA: 14, LVB: 12 }; // 33 coef.
  const p = bacProjection('BAC_STMG', { official });
  assert.equal(p.total, 100);
  assert.deepEqual([p.acquired, p.acquiredCoef, p.remainingCoef], [380, 33, 67]);
  assert.deepEqual([p.needed[10], p.needed[12], p.needed[16]], [9.25, 12.24, 18.21]);
  const blanc = Object.fromEntries(EXAMS.BAC_STMG.parts.map((x) => [x.id, 12]));
  const q = bacProjection('BAC_STMG', { official, blanc });
  assert.equal(q.blancAverage, 12);
  assert.equal(q.projected, 11.84); // (380 + 12 × 67) / 100
  assert.ok(q.complete);
  assert.equal(bacProjection('BAC_G', { official: { FR_E: 3, FR_O: 4 } }).needed[16], 17.39);
  assert.equal(bacProjection('BAC_G', { official: { FR_E: 2, FR_O: 2, MA_EA: 2, SPE_AB: 2, HG: 2, EMC: 2, ES: 2, LVA: 2, LVB: 2 } }).needed[16], null);
});

import { passport, colleErrors, validateMeasure as vm2 } from '../src/rules/discipline.js';
test('passeport de vie scolaire : carnet selon l\'ancienneté, autres oublis au choix, 3 retards = une colle', () => {
  const attendance = ['2026-10-01', '2026-10-05', '2026-10-08', '2026-10-12'].map((date) => ({ student: 'A', kind: 'RETARD', date }));
  const forgets = [{ id: 'o1', student: 'A', date: '2026-10-07', kind: 'Matériel', note: 'calculatrice', by: 'M. Rasolo' }];
  let p = passport('A', { attendance, forgets, colles: [] });
  assert.equal(p.toGive.length, 1); // matériel : pas de colle automatique
  assert.match(p.toGive[0].reason, /3 retards \(01\/10, 05\/10, 08\/10\)/);
  assert.deepEqual(p.toGive[0].choices, [1, 2]);
  assert.equal(p.latesInCycle, 1);
  p = passport('A', { attendance, forgets: [{ ...forgets[0], colle: true }], colles: [] });
  assert.equal(p.toGive.length, 2); // colle demandée par le professeur
  assert.match(p.toGive[1].reason, /demandée par M. Rasolo/);
  const colles = [{ student: 'A', kind: 'COLLE', cause: 'RETARDS', hours: 2, status: 'FAITE', date: '2026-10-09' }, { student: 'A', kind: 'COLLE', cause: 'OUBLI', forgetId: 'o1', hours: 1, status: 'A_FAIRE', date: '2026-10-08' }, { student: 'A', kind: 'TIG', hours: 1, status: 'A_FAIRE', date: '2026-10-10' }];
  p = passport('A', { attendance, forgets, colles });
  assert.deepEqual([p.toGive.length, p.collesDue, p.collesDone, p.tig], [0, 1, 2, 1]);
  // carnet de liaison : ancien élève 1 oubli = 1 h ; nouvel élève 2 oublis = 1 h
  const carnet = (id, date) => ({ id, student: 'B', date, kind: 'Carnet de liaison' });
  assert.equal(passport('B', { forgets: [carnet('k1', '2026-10-05')] }).toGive.length, 1);
  assert.equal(passport('B', { forgets: [carnet('k1', '2026-10-05')] }, { isNew: true }).toGive.length, 0);
  const two = passport('B', { forgets: [carnet('k1', '2026-10-05'), carnet('k2', '2026-10-09')] }, { isNew: true });
  assert.equal(two.toGive.length, 1);
  assert.equal(two.toGive[0].forgetId, 'k2');
  assert.match(two.toGive[0].reason, /2 fois \(05\/10, 09\/10\) — nouvel élève/);
  assert.equal(passport('B', { forgets: [carnet('k1', '2026-10-05'), carnet('k2', '2026-10-09')], colles: [{ student: 'B', kind: 'COLLE', cause: 'OUBLI', forgetId: 'k2', hours: 1, status: 'A_FAIRE', date: '2026-10-09' }] }, { isNew: true }).toGive.length, 0);
  assert.equal(colleErrors({ kind: 'COLLE', hours: 3, when: '2026-10-21T13:00' }).length, 1);
  // TIG : Direction seulement
  assert.equal(vm2({ measureId: 'TIG', authorRole: 'PROFESSEUR', reason: 'x', student: 'A' }).length, 1);
  assert.equal(vm2({ measureId: 'TIG', authorRole: 'VIE_SCOLAIRE', reason: 'x', student: 'A' }).length, 1);
  assert.deepEqual(vm2({ measureId: 'TIG', authorRole: 'DIRECTION', reason: 'x', student: 'A' }), []);
  assert.deepEqual(vm2({ measureId: 'AVERTISSEMENT', authorRole: 'PROFESSEUR', reason: 'x', student: 'A' }), []);
});

import { justification, justifyDeadline } from '../src/rules/attendance.js';
test('justification : 24 h au plus après le début de l\'absence, ensuite non justifiée', () => {
  const a = { date: '2026-10-13', slot: '07h00–09h00', justified: false };
  assert.equal(justifyDeadline(a), '2026-10-14T07:00');
  assert.deepEqual(justification(a, '2026-10-13T11:00'), { status: 'A_JUSTIFIER', deadline: '2026-10-14T07:00', hoursLeft: 20 });
  assert.equal(justification(a, '2026-10-14T07:00').status, 'NON_JUSTIFIEE');
  assert.equal(justification(a, '2026-10-14T09:30').status, 'NON_JUSTIFIEE'); // même s'ils viennent ensuite
  assert.equal(justifyDeadline({ date: '2026-10-13', slot: 'Journée' }), '2026-10-14T07:00');
  assert.equal(justifyDeadline({ date: '2026-10-13', slot: '13h30–15h30' }), '2026-10-14T13:30');
  assert.equal(justification({ ...a, justified: true }, '2026-10-20T07:00').status, 'JUSTIFIEE');
});

import { objectState, canDecideDuration, objectOf } from '../src/rules/discipline.js';
test('objets confisqués : durée décidée par la Direction ou le secrétariat', () => {
  const settings = { calendar: [] };
  const o = { action: 'CONFISCATION', object: 'Écouteurs sans fil', at: '2026-10-13T10:00', duration: null, returned: null };
  assert.equal(objectState(o, '2026-10-13T11:00', settings), 'A_DECIDER');
  assert.equal(objectState({ ...o, duration: '24H' }, '2026-10-13T11:00', settings), 'EN_GARDE');
  assert.equal(objectState({ ...o, duration: '24H' }, '2026-10-14T10:00', settings), 'A_RENDRE');
  assert.equal(objectState({ ...o, duration: '24H', returned: { at: 'x' } }, '2026-10-14T10:00', settings), 'RENDU');
  assert.deepEqual(['DIRECTION', 'BUREAU', 'VIE_SCOLAIRE', 'ENSEIGNANT'].map(canDecideDuration), [true, true, false, false]);
  assert.equal(objectOf({ object: 'Autre', objectNote: 'Puff' }), 'Puff');
  assert.equal(objectOf({}), 'Téléphone');
});

import { readFileSync } from 'node:fs';
import { readXlsx, sheetRows, excelDate } from '../src/xlsxRead.js';
import { bookToImport, withExtras } from '../src/rules/templateImport.js';

test('modèle Excel : lecture du classeur, ligne « Exemple » ignorée', async () => {
  const book = await readXlsx(readFileSync(new URL('../../modeles/modele-import-chateaubriand.xlsx', import.meta.url)));
  assert.equal(Object.keys(book).length, 12); // Lisez-moi + 11 onglets
  assert.equal(book['1 Élèves'][0][1], 'Nom');
  assert.equal(sheetRows(book['1 Élèves']).length, 0);
  assert.equal(excelDate(46300), '05/10/2026');
});

test('modèle Excel : élèves, responsables, professeurs, notes officielles de 1re, inventaire (données fictives)', async () => {
  const sheet = (name, rows) => ({ name, rows });
  const bytes = buildXlsx([
    sheet('1 Élèves', [['N° (matricule)', 'Nom', 'Prénom(s)', 'Prénom d\'usage', 'Sexe', 'Née le', 'Classe', 'Allergies'], ['Exemple', 'X', 'Y'], ['TS-001', 'RABE', 'Jean Luc', 'Luc', 'M', '01/02/2008', 'Terminale STMG', 'Paracétamol']]),
    sheet('2 Responsables', [['N° élève (matricule)', 'Nom de l\'élève', 'Lien', 'Nom', 'Prénom', 'Téléphone', 'E-mail', 'À appeler en urgence'], ['TS-001', '', 'Mère', 'RABE', 'Lalao', '034 11 222 33', 'L@EX.MG', 'Oui']]),
    sheet('3 Personnel', [['Nom', 'Prénom', 'Fonction', 'Matière(s)', 'Classe(s)'], ['RAKOTO', 'Mia', 'Professeur', 'Management, Droit', '1re STMG, Terminale STMG'], ['BE', 'Paul', 'CPE', '', '']]),
    sheet('6 Notes officielles 1re', [['N° élève (matricule)', 'Nom de l\'élève', 'Français écrit', 'Français oral', 'Mathématiques (anticipée)', 'Spécialité abandonnée (ou SGN)', 'Histoire-géo et EMC', 'Ens. scientifique (ou maths STMG)', 'LVA', 'LVB'], ['TS-001', 'RABE Jean Luc', '11', '13,5', '12', '9', '10', '8', 'abs', '25']]),
    sheet('10 Inventaire', [['Catégorie', 'Article', 'Quantité', 'Dont cassés', 'Lieu', 'Seuil de recommande', 'Péremption'], ['Trousse de secours', 'Doliprane 500 mg', '10', '0', 'Secrétariat', '5', '30/06/2027']]),
  ]);
  const r = bookToImport(await readXlsx(bytes));
  assert.match(r.studentsTsv, /^N° \(matricule\)\tNom/);
  assert.ok(!r.studentsTsv.includes('Exemple'));
  assert.equal(r.staffTsv, 'Nom\tMatière\tClasse\nRAKOTO Mia\tManagement, Droit\t1re STMG, Terminale STMG'); // la CPE n'est pas un enseignement
  assert.equal(r.guardians['RABE JEAN LUC'][0].email, 'l@ex.mg');
  assert.deepEqual(r.official['RABE JEAN LUC'], { FR_E: 11, FR_O: 13.5, MA_EA: 12, SGN: 9, HG: 10, EMC: 10, MA: 8, LVA: 'ABS' }); // STMG : SGN et maths
  assert.equal(r.officialErrors.length, 1); // 25 / 20
  assert.deepEqual([r.inventory[0].cat, r.inventory[0].expires, r.inventory[0].min], ['Trousse de secours', '2027-06-30', 5]);
  const [s] = withExtras([{ lastName: 'RABE', firstName: 'Jean Luc', guardians: [] }], r);
  assert.deepEqual([s.usualName, s.sex, s.health.allergies, s.guardians.length], ['Luc', 'M', 'Paracétamol', 1]);
});

import { AMBIANCES, PALETTES, MOTIFS, NOT_SECULAR, activeAmbiance, ambianceErrors, catalog, ambianceConfig } from '../src/rules/ambiances.js';
test('ambiances : dates (hémisphère sud), Nouvel An lunaire, chevauchements, réglages', () => {
  assert.equal(activeAmbiance('2026-10-18').id, 'OCTOBRE_ROSE');
  assert.equal(activeAmbiance('2026-10-28').id, 'OCTOBRE_ROSE'); // plus d'Halloween
  assert.equal(activeAmbiance('2026-12-24').id, 'FIN_ANNEE'); // pas de Noël : fêtes de fin d'année, laïques
  assert.equal(activeAmbiance('2027-01-03').id, 'NOUVEL_AN'); // décembre → janvier
  assert.equal(activeAmbiance('2026-09-25').id, 'PRINTEMPS'); // printemps austral
  assert.equal(activeAmbiance('2027-03-28').id, 'MEMOIRE_1947'); // la plus courte l'emporte sur l'automne
  assert.equal(activeAmbiance('2027-03-24').id, 'AUTOMNE');
  // Nouvel An lunaire : 6 février 2027 (Chèvre), de 3 jours avant à 4 jours après ; date inconnue → rien
  assert.equal(activeAmbiance('2027-02-03').id, 'NOUVEL_AN_LUNAIRE');
  assert.equal(activeAmbiance('2027-02-06').greeting, 'Bonne année de la Chèvre !');
  assert.equal(activeAmbiance('2027-02-11'), null);
  assert.equal(activeAmbiance('2035-02-08'), null);
  assert.equal(activeAmbiance('2026-11-25'), null);
  assert.equal(activeAmbiance('2026-10-18', { mode: 'OFF' }), null);
  assert.equal(activeAmbiance('2026-11-25', { mode: 'INDEPENDANCE' }).id, 'INDEPENDANCE');
  assert.equal(activeAmbiance('2026-10-18', { mode: 'NOEL' }).id, 'OCTOBRE_ROSE'); // ancienne valeur : automatique
  // anciens réglages (settings.seasonal) repris
  assert.equal(ambianceConfig({ seasonal: { mode: 'OFF' } }).mode, 'OFF');
  // une ambiance ajoutée par la Direction l'emporte sur les ambiances prévues aux mêmes dates
  const custom = { id: 'PERSO_1', label: 'Semaine de la Grande Guerre', from: '11-02', to: '11-13', palette: 'sobre', motif: 'aucun', note: { title: '1914-1918', text: 'Projet des 3e.' } };
  assert.equal(activeAmbiance('2026-11-10', { custom: [custom] }).id, 'PERSO_1');
  // note corrigée par la Direction
  assert.equal(activeAmbiance('2026-10-18', { notes: { OCTOBRE_ROSE: { title: 'T', text: 'X' } } }).note.title, 'T');
});

test('ambiances : école laïque, palettes et motifs connus', () => {
  AMBIANCES.forEach((a) => {
    assert.ok(!NOT_SECULAR.test(`${a.id} ${a.label} ${a.greeting} ${a.note?.title ?? ''} ${a.note?.text ?? ''}`), `${a.id} : connotation religieuse`);
    assert.ok(PALETTES[a.palette] && MOTIFS[a.motif], `${a.id} : palette ou motif inconnu`);
  });
  assert.ok(ambianceErrors({ label: 'Noël à l\'école', from: '12-01', to: '12-20', palette: 'rouge', motif: 'etoiles' }).some((e) => e.includes('laïque')));
  assert.ok(ambianceErrors({ label: 'Thème libre', from: '12-01', to: '12-20', palette: 'fluo', motif: 'etoiles' }).some((e) => e.includes('palette')));
  // une ambiance invalide n'entre pas au catalogue
  assert.equal(catalog({ custom: [{ id: 'X', label: 'Halloween', from: '10-31', to: '10-31', palette: 'ambre', motif: 'aucun' }] }).length, AMBIANCES.length);
  // les commémorations restent sobres : pas d'animation
  ['ARMISTICE', 'MEMOIRE_1947'].forEach((id) => assert.equal(AMBIANCES.find((a) => a.id === id).motif, 'aucun'));
});

test('ambiances : contrastes WCAG lus dans styles/ambiances.css (AAA pour le texte, AA pour la barre)', () => {
  const css = readFileSync(new URL('../src/styles/ambiances.css', import.meta.url), 'utf8');
  const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const vars = (block) => Object.fromEntries([...block.matchAll(/--amb-([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
  const blocks = { defaut: vars(css.match(/:root \{([^}]*)\}/)[1]) };
  Object.keys(PALETTES).forEach((p) => {
    const m = css.match(new RegExp(`:root\\.ambiance--${p}\\s*\\{([^}]*)\\}`));
    assert.ok(m, `palette ${p} absente du CSS`);
    blocks[p] = vars(m[1]);
  });
  Object.entries(blocks).forEach(([p, v]) => {
    ['accent', 'topbar-end', 'band-bg', 'band-fg', 'note-bg', 'note-fg', 'note-border', 'link'].forEach((k) => assert.ok(v[k], `${p} : --amb-${k} manquant`));
    assert.ok(ratio(v['band-fg'], v['band-bg']) >= 7, `${p} : bande ${ratio(v['band-fg'], v['band-bg']).toFixed(2)} < 7`);
    assert.ok(ratio(v['note-fg'], v['note-bg']) >= 7, `${p} : encart ${ratio(v['note-fg'], v['note-bg']).toFixed(2)} < 7`);
    assert.ok(ratio(v.link, v['note-bg']) >= 7, `${p} : lien < 7`);
    assert.ok(ratio('#ffffff', v['topbar-end']) >= 4.5, `${p} : barre du haut ${ratio('#ffffff', v['topbar-end']).toFixed(2)} < 4,5`);
  });
});

import { newPost, moderate, visiblePosts, postErrors, withoutImageRights } from '../src/rules/schoolLife.js';
test('vie de l\'école : seule la Direction publie ; secrétariat, CPE, profs et élèves proposent', () => {
  const photos = ['data:image/png;base64,x'];
  const dir = newPost({ title: 'Octobre rose', photos }, { role: 'DIRECTION', author: 'Direction', at: '2026-10-09T10:00' });
  const cpe = newPost({ title: 'Tournoi', photos }, { role: 'VIE_SCOLAIRE', author: 'M. Be', at: '2026-10-09T11:00' });
  const pupil = newPost({ title: 'Nos photos', photos }, { role: 'ELEVE', author: 'Aina', at: '2026-10-10T12:00' });
  assert.deepEqual([dir.status, cpe.status, pupil.status], ['PUBLIEE', 'EN_ATTENTE', 'EN_ATTENTE']);
  assert.equal(postErrors({ title: '', photos: [] }).length, 2);
  assert.throws(() => moderate(pupil, { role: 'VIE_SCOLAIRE', by: 'M. Be', approve: true, imageRightsChecked: true }), /Seule la Direction/);
  assert.throws(() => moderate(pupil, { role: 'DIRECTION', by: 'Direction', approve: true }), /droit à l'image/);
  assert.throws(() => moderate(pupil, { role: 'DIRECTION', by: 'Direction', approve: false }), /Expliquez/);
  const ok = moderate(pupil, { role: 'DIRECTION', by: 'Direction', approve: true, imageRightsChecked: true });
  assert.equal(ok.status, 'PUBLIEE');
  const posts = [dir, pupil];
  assert.equal(visiblePosts(posts, { role: 'PARENT', author: 'Parent' }).length, 1);
  assert.equal(visiblePosts(posts, { role: 'ELEVE', author: 'Aina' }).length, 2); // l'auteur voit sa proposition
  assert.equal(visiblePosts([cpe], { role: 'VIE_SCOLAIRE', author: 'Autre' }).length, 0); // la CPE ne modère plus
  assert.deepEqual(withoutImageRights([{ cls: '1re STMG', lastName: 'A', firstName: 'B', authorizations: { image: false } }, { cls: '1re STMG', lastName: 'C', firstName: 'D', authorizations: { image: true } }], '1re STMG'), ['A B']);
});

import * as pub from '../src/rules/publication.js';
test('publication : seule la Direction publie, le secrétariat et la CPE passent par la validation', () => {
  const hanta = { role: 'BUREAU', name: 'Mme Hanta', at: '2026-10-12T09:00' };
  const dir = { role: 'DIRECTION', name: 'Cheffe d\'établissement', at: '2026-10-13T08:00' };
  const prof = { role: 'ENSEIGNANT', name: 'Mme Ranaivo', at: '2026-10-12T10:00' };
  assert.throws(() => pub.create('ANNONCE', { title: 'x' }, prof), /Direction, le secrétariat, la CPE, les délégués ou le BDE/);
  let a = pub.create('ANNONCE', { title: 'Réunion', text: 'Mardi' }, hanta);
  assert.equal(a.status, 'BROUILLON');
  assert.throws(() => pub.approve(a, dir), /Rien à valider/);
  a = pub.submit(a, hanta);
  assert.equal(a.status, 'EN_ATTENTE');
  assert.throws(() => pub.edit(a, { title: 'y' }, hanta), /Déjà envoyée/);
  assert.throws(() => pub.approve(a, { ...hanta }), /Seule la Direction/);
  a = pub.sendBack(a, dir, 'Préciser l\'heure');
  assert.deepEqual([a.status, a.note], ['A_REVOIR', 'Préciser l\'heure']);
  a = pub.submit(pub.edit(a, { text: 'Mardi 17h' }, hanta), hanta);
  a = pub.approve(a, dir, { patch: { title: 'Réunion parents-professeurs' } });
  assert.deepEqual([a.status, a.title, a.editedByDirection], ['PUBLIEE', 'Réunion parents-professeurs', true]);
  assert.equal(pub.signature(a), 'Secrétariat · validée par la Direction');
  assert.match(pub.trail(a), /Rédigée par Mme Hanta \(Secrétariat\) le 12\/10, corrigée par la Direction, publiée par Cheffe d'établissement le 13\/10/);
  assert.deepEqual(a.history.map((h) => h.action), ['CREEE', 'ENVOYEE', 'RENVOYEE', 'ENVOYEE', 'CORRIGEE', 'PUBLIEE']);
  const d = pub.create('ANNONCE', { title: 'Portes ouvertes' }, dir, { send: true });
  assert.deepEqual([d.status, pub.signature(d)], ['PUBLIEE', 'Direction']);
  // Vie de l'école : un professeur propose ; publication seulement avec le droit à l'image vérifié
  let v = pub.create('VIE_ECOLE', { title: 'Sortie' }, prof, { send: true });
  assert.equal(v.status, 'EN_ATTENTE');
  assert.throws(() => pub.approve(v, dir), /droit à l'image/);
  v = pub.approve(v, dir, { checks: { imageRights: true } });
  assert.equal(pub.signature({ ...v, authorDisplay: 'Mme Ranaivo' }), 'Proposée par Mme Ranaivo · publiée par la Direction');
  assert.equal(pub.isPublic({ title: 'ancienne' }), true);
});

import { featureVisible, featureMode } from '../src/features.js';
import { saveDecision } from '../src/rules/generalAppreciation.js';
test('rubriques modulaires : visibles, Direction seulement ou masquées ; décision du conseil avec l\'appréciation', () => {
  assert.equal(featureMode({}, 'caisse.tarifs'), 'DIRECTION'); // par défaut, réservée à la Direction
  assert.ok(featureVisible({}, 'caisse.tarifs', 'DIRECTION'));
  assert.ok(!featureVisible({}, 'caisse.tarifs', 'BUREAU'));
  assert.ok(!featureVisible({ features: { 'vie-ecole': 'AUCUN' } }, 'vie-ecole', 'DIRECTION'));
  assert.ok(featureVisible({}, undefined, 'BUREAU'));
  const e = saveDecision({ text: 'Bon trimestre', status: 'VALIDEE' }, 'ENCOURAGEMENTS', 'BUREAU');
  assert.deepEqual([e.decision, e.status], ['ENCOURAGEMENTS', 'BROUILLON']); // à revalider par la Direction
  assert.throws(() => saveDecision({}, 'X', 'ENSEIGNANT'));
});

import { mandatesOf, can, audienceErrors, classMandateErrors, NEVER, serviceLabel } from '../src/rules/mandates.js';
test('mandats d\'élèves : délégué (sa classe), BDE (son site), jamais de notes ni de paramètres, validation obligatoire', () => {
  const delegue = { role: 'ELEVE', mandates: mandatesOf(['DELEGUE'], { cls: '1re STMG' }) };
  const bde = { role: 'ELEVE', mandates: mandatesOf(['BDE_PRESIDENT'], { cls: 'Terminale STMG' }) };
  const eleve = { role: 'ELEVE', mandates: mandatesOf(['SPORT'], { cls: '1re STMG' }) };
  assert.deepEqual([can(delegue, 'ANNONCE_CLASSE'), can(delegue, 'EVENEMENT'), can(bde, 'EVENEMENT'), can(eleve, 'ANNONCE_CLASSE')], [true, false, true, false]);
  assert.equal(bde.mandates[0].president, true);
  NEVER.forEach((c) => assert.equal(can({ mandates: [...delegue.mandates, ...bde.mandates] }, c), false, c));
  const m = delegue.mandates[0];
  assert.deepEqual(audienceErrors(m, { roles: ['ELEVE'], site: 'TMV', scope: 'CLASS', values: ['1re STMG'] }), []);
  assert.equal(audienceErrors(m, { roles: ['ELEVE', 'PARENT'], site: 'TMV', scope: 'CLASS', values: ['1re STMG'] }).length, 1);
  assert.equal(audienceErrors(m, { roles: ['ELEVE'], site: 'TMV', scope: 'CLASS', values: ['2de'] }).length, 1);
  assert.deepEqual(audienceErrors(bde.mandates[0], { roles: ['ELEVE'], site: 'TMV', scope: 'ALL', values: [] }), []);
  assert.equal(classMandateErrors({ a: ['DELEGUE'], b: ['DELEGUE'], c: ['DELEGUE'] }).length, 1);
  // le circuit de la Direction s'applique : jamais publié directement
  const a = pub.create('ANNONCE', { title: 'Sortie de classe', service: serviceLabel(m) }, { role: 'DELEGUE', name: 'Aina', at: '2026-10-13T12:00' }, { send: true });
  // relecture de la CPE d'abord : la Direction ne voit rien avant
  assert.equal(a.status, 'A_RELIRE');
  const dir = { role: 'DIRECTION', name: 'Direction', at: '2026-10-13T16:00' };
  const cpe = { role: 'VIE_SCOLAIRE', name: 'M. Be', at: '2026-10-13T14:00' };
  assert.throws(() => pub.approve(a, dir), /Rien à valider/);
  assert.throws(() => pub.forward(a, { role: 'BUREAU', name: 'Mme Hanta', at: 'x' }), /CPE/);
  assert.throws(() => pub.cpeSendBack(a, cpe, ''), /revoir/);
  const back = pub.cpeSendBack(a, cpe, 'Préciser l\'heure');
  assert.equal(back.status, 'A_REVOIR');
  const again = pub.submit(back, { role: 'DELEGUE', name: 'Aina', at: '2026-10-13T15:00' });
  assert.equal(again.status, 'A_RELIRE');
  const relue = pub.forward(again, cpe);
  assert.equal(relue.status, 'EN_ATTENTE');
  const ok = pub.approve(relue, dir);
  assert.equal(pub.signature(ok), 'Délégués de 1re STMG · validée par la Direction');
  assert.deepEqual(ok.history.map((h) => h.action), ['CREEE', 'ENVOYEE', 'RENVOYEE', 'ENVOYEE', 'RELUE', 'PUBLIEE']);
  const ev = pub.create('EVENEMENT', { title: 'Soirée de fin d\'année', service: 'Bureau des élèves (BDE)' }, { role: 'BDE', name: 'Mamy', at: '2026-10-13T12:00' }, { send: true });
  assert.equal(ev.status, 'A_RELIRE');
  assert.throws(() => pub.create('EVENEMENT', { title: 'x' }, { role: 'DELEGUE', name: 'Aina', at: 'x' }), /proposer/);
  assert.equal(can(delegue, 'CONTACT_CPE'), false); // la messagerie suffit
});

test('annulation d\'un cours le jour même : publiée tout de suite par le secrétariat ou la CPE, sinon validation', () => {
  const at = '2026-10-20T07:15';
  const notice = { title: 'Maths (1re STMG) : cours annulé', text: '…', urgent: 'ANNULATION_JOUR', date: '2026-10-20' };
  const bureau = pub.create('ANNONCE', notice, { role: 'BUREAU', name: 'Mme Hanta', at }, { send: true });
  assert.equal(bureau.status, 'PUBLIEE');
  assert.equal(pub.signature(bureau), 'Secrétariat · annulation du jour');
  assert.equal(pub.create('ANNONCE', notice, { role: 'VIE_SCOLAIRE', name: 'M. Be', at }, { send: true }).status, 'PUBLIEE');
  // pas le jour même, ou un autre type d'avis : circuit normal
  assert.equal(pub.create('ANNONCE', { ...notice, date: '2026-10-21' }, { role: 'BUREAU', name: 'Mme Hanta', at }, { send: true }).status, 'EN_ATTENTE');
  assert.throws(() => pub.create('ANNONCE', notice, { role: 'DELEGUE', name: 'Aina', at }, { send: true }), /jour même/);
});

import { csvCell } from '../src/rules/csv.js';
test('exports CSV : une formule n\'est jamais exécutée par Excel, les nombres restent des nombres', () => {
  assert.equal(csvCell('=HYPERLINK("http://x","clic")'), '"\'=HYPERLINK(""http://x"",""clic"")"');
  assert.equal(csvCell('+33 6 12'), '+33 6 12'); // numéro : reste tel quel
  assert.equal(csvCell('@SUM(A1)'), '\'@SUM(A1)');
  assert.equal(csvCell('-cmd|calc'), '\'-cmd|calc');
  assert.equal(csvCell('-5 000'), '-5 000');
  assert.equal(csvCell(-12.5), '-12.5');
  assert.equal(csvCell('Très bon trimestre ; continuez'), '"Très bon trimestre ; continuez"');
  assert.equal(csvCell(null), '');
});

import { isExpired, wipeLocalData, REAL_DATA_IDLE_DAYS } from '../src/privacy.js';
test('données réelles : effacées après 30 jours sans utilisation (réglages et tarifs gardés)', () => {
  const now = Date.parse('2026-10-18T20:00:00Z');
  assert.equal(REAL_DATA_IDLE_DAYS, 30);
  assert.equal(isExpired('2026-10-17T07:00:00Z', now), false); // utilisée hier : tout est gardé
  assert.equal(isExpired('2026-09-10T07:00:00Z', now), true);
  assert.equal(isExpired(undefined, now), false);
  const data = { 'ent-import-v1': '{}', 'ent-fiche-v1': '{}', 'ent-s-sanctions': '[]', 'ent-k-moi': '{}', 'ent-k-tarifs': '[]', 'ent-chateaubriand-settings-v3': '{}', 'ent-ambiance-prefs-v1': '{}', autre: 'x' };
  const store = { get length() { return Object.keys(data).length; }, key: (i) => Object.keys(data)[i], removeItem: (k) => { delete data[k]; } };
  assert.equal(wipeLocalData(store), 4);
  assert.deepEqual(Object.keys(data).sort(), ['autre', 'ent-ambiance-prefs-v1', 'ent-chateaubriand-settings-v3', 'ent-k-tarifs']);
});

import { DIRECTION_TREE, FAMILY_SECTIONS, arrangeNav } from '../src/rules/navigation.js';
test('navigation : Direction en 5 rubriques, un seul emplacement par écran, rien « bientôt » dans le menu', () => {
  assert.equal(DIRECTION_TREE.length, 5);
  const ids = DIRECTION_TREE.flatMap((g) => g.ids).map((i) => i.replace(/\?$/, ''));
  assert.equal(new Set(ids).size, ids.length, 'écran présent deux fois');
  // « ? » : écran présent dans une seule version (en ligne, site d'essai). Le menu affiché est le menu court
  // (rules/menuLayout.js, rubriques à onglets) : cette liste peut donc compter jusqu'à 12 entrées par groupe.
  DIRECTION_TREE.forEach((g) => assert.ok(g.ids.filter((i) => !i.endsWith('?')).length <= 10 && g.ids.length <= 12, `${g.group} : trop d'entrées`));
  ['students', 'exams'].forEach((id) => assert.ok(!ids.includes(id), `${id} ne doit pas être dans le menu`));
  assert.ok(ids.includes('timetable'), 'les emplois du temps sont maintenant un vrai écran');
  assert.ok(ids.includes('mandates') && ids.includes('feedback'), 'Délégués et BDE et Avis du pilote sont dans le menu');
});

test('navigation : l\'arborescence ne garde que les entrées existantes, dans son ordre ; un identifiant inconnu est refusé', () => {
  const groups = [{ group: 'A', items: [{ id: 'x' }, { id: 'y' }, { id: 'z' }] }];
  const tree = [{ group: 'Nouveau', ids: ['z', 'x'] }];
  assert.deepEqual(arrangeNav(tree, groups), [{ group: 'Nouveau', items: [{ id: 'z' }, { id: 'x' }] }]);
  assert.throws(() => arrangeNav([{ group: 'B', ids: ['inconnu'] }], groups), /inconnu/);
});

test('navigation : portail famille en 4 sections de 3 au plus, entrées réservées aux parents bien marquées', () => {
  assert.equal(FAMILY_SECTIONS.length, 4);
  const entries = FAMILY_SECTIONS.flatMap(([, items]) => items);
  assert.equal(new Set(entries.map(([id]) => id)).size, entries.length, 'entrée présente deux fois');
  FAMILY_SECTIONS.forEach(([title, items]) => assert.ok(items.length <= 3, `${title} : plus de 3 entrées`));
  const parentOnly = entries.filter((e) => e[3] === 'PARENT').map((e) => e[0]).sort();
  assert.deepEqual(parentOnly, ['fiche', 'payments', 'reenrol', 'signature']); // « Mettre à jour » : depuis la fiche
  assert.ok(!entries.some(([id]) => id === 'update'));
});

import { sortTasks, taskErrors, tasksFor, isOverdue } from '../src/rules/tasks.js';
test('tâches : priorité, échéance facultative, retard en tête, chacun voit les siennes', () => {
  const today = '2026-10-20';
  const l = [
    { id: 'a', title: 'A', assignee: 'BUREAU', priority: 'BASSE', due: null, done: false, createdBy: 'DIRECTION' },
    { id: 'b', title: 'B', assignee: 'BUREAU', priority: 'HAUTE', due: '2026-10-25', done: false, createdBy: 'DIRECTION' },
    { id: 'c', title: 'C', assignee: 'BUREAU', priority: 'NORMALE', due: '2026-10-18', done: false, createdBy: 'DIRECTION' },
    { id: 'd', title: 'D', assignee: 'BUREAU', priority: 'HAUTE', due: null, done: true, createdBy: 'DIRECTION' },
    { id: 'e', title: 'E', assignee: 'DIRECTION', priority: 'NORMALE', due: '2026-10-20', done: false, createdBy: 'DIRECTION' },
  ];
  assert.deepEqual(sortTasks(tasksFor(l, 'BUREAU'), today).map((t) => t.id), ['c', 'b', 'a', 'd']); // retard, haute, basse, fait
  assert.equal(isOverdue(l[2], today), true);
  assert.equal(tasksFor(l, 'DIRECTION').length, 5); // la Direction suit aussi ce qu'elle a confié
  assert.equal(tasksFor(l, 'VIE_SCOLAIRE').length, 0);
  assert.deepEqual(taskErrors({ title: 'x', assignee: 'BUREAU', priority: 'NORMALE', due: null }), []);
  assert.equal(taskErrors({ title: ' ', assignee: 'X', priority: 'URGENT' }).length, 3);
});

import { backupSheets } from '../src/rules/backup.js';
test('sauvegarde : un onglet par type de données, sommaire, photos exclues d\'Excel', () => {
  const sheets = backupSheets([
    ['ent-annonces-v2', { list: [{ id: 'n1', title: 'Sortie', photos: ['data:image/jpeg;base64,xx'] }], acks: { 'n1|a': true } }],
    ['ent-taches-v1', [{ id: 't1', title: 'Relire', done: false, due: null }]],
  ], '2026-10-20');
  assert.deepEqual(sheets.map((s) => s.name), ['Sommaire', 'annonces.list', 'annonces', 'taches']);
  assert.deepEqual(sheets[3].rows, [['id', 'title', 'done', 'due'], ['t1', 'Relire', 'non', '']]);
  assert.equal(sheets[1].rows[1][2], '["[photo]"]'); // photos jamais dans Excel, même dans un tableau
  assert.ok(!JSON.stringify(sheets).includes('base64'));
  assert.deepEqual(sheets[0].rows.slice(2), [['annonces.list', 1], ['annonces', 1], ['taches', 1]]);
});

test('ambiances : le message de la bande ne répète ni le libellé ni sa date', () => {
  AMBIANCES.forEach((a) => {
    assert.ok(!a.greeting.toLowerCase().includes(a.label.toLowerCase()), `${a.id} : le message reprend le libellé`);
    (a.label.match(/\d+/g) ?? []).forEach((n) => assert.ok(!a.greeting.includes(n), `${a.id} : la date ${n} est répétée`));
  });
});

import { fullBacTranscript } from '../src/rules/mockExam.js';
test('relevé complet de Terminale : notes officielles de 1re + bac blanc, total sur 100', () => {
  const official = { FR_E: 8, FR_O: 12, MA_EA: 10, SGN: 2, HG: 11, EMC: 14, MA: 9, LVA: 13, LVB: 12 };
  const blanc = { PHI: 10, MSGN: 16, DE: 11, GO: 12, HG: 10, EMC: 12, MA: 10, LVA: 14, LVB: 11, EPS: 15 };
  const t = fullBacTranscript('BAC_STMG', { official, blanc });
  assert.equal(t.total, 100);
  assert.equal(t.sections[0].coef + t.sections[1].coef, 100);
  assert.equal(t.sections[0].rows.find((r) => r.id === 'SGN').points, 16); // 2 × coef 8
  assert.ok(t.complete);
  assert.equal(t.coef, 100);
  assert.equal(t.average, Math.round(t.points) / 100); // points sur 100 coefficients
  const partial = fullBacTranscript('BAC_STMG', { official: {}, blanc });
  assert.ok(partial.officialMissing);
  assert.equal(partial.decision, '');
});

import { importOfficial, officialHeaders } from '../src/rules/mockExam.js';
test('import des notes officielles de 1re : par libellé d\'épreuve, élève de la classe, notes sur 20', () => {
  const h = officialHeaders('BAC_STMG');
  assert.equal(h[0], 'Élève (NOM Prénom)');
  assert.ok(h.some((x) => x.startsWith('Français — écrit')));
  const row = (line, name, fr, ma) => ({ line, [h[0]]: name, [h[1]]: fr, [h.find((x) => x.startsWith('Mathématiques (épreuve'))]: ma });
  const r = importOfficial([row(2, 'RAKOTO Aina', '12,5', 'abs'), row(3, 'INCONNU Paul', '10', ''), row(4, 'RABE Lina', '25', '')], 'BAC_STMG', ['RAKOTO Aina', 'RABE Lina']);
  assert.deepEqual(r.official['RAKOTO Aina'], { FR_E: 12.5, MA_EA: 'ABS' });
  assert.equal(r.errors.length, 2);
  assert.match(r.errors[0], /INCONNU Paul/);
  assert.match(r.errors[1], /« 25 »/);
});

import { documentsFor as docsFor, schoolDirectory, knownSchool, validateProfile as vp } from '../src/rules/enrollment.js';
test('inscription : pièces selon la classe (brevet, épreuves anticipées, redoublants) et annuaire des écoles', () => {
  const ids = (k, c, o) => docsFor(k, c, o).map((d) => d.id);
  assert.ok(ids('INSCRIPTION', '2de', { dnb: 'OBTENU' }).includes('RELEVE_DNB'));
  assert.ok(!ids('INSCRIPTION', '2de', { dnb: 'NON_PRESENTE' }).includes('RELEVE_DNB'));
  assert.ok(ids('INSCRIPTION', 'Terminale STMG').includes('RELEVE_ANTICIPEES'));
  assert.ok(!ids('REINSCRIPTION', 'Terminale STMG').includes('RELEVE_ANTICIPEES'));
  assert.ok(ids('REINSCRIPTION', '1re Générale', { repeating: true }).includes('RELEVES_REDOUBLANT'));
  assert.ok(!ids('INSCRIPTION', '4e', { repeating: true }).includes('RELEVES_REDOUBLANT'));
  const dir = schoolDirectory([{ previousSchool: 'Le Petit Prince', previousSystem: 'FRANCAIS' }, { previousSchool: 'le petit prince', previousSystem: 'FRANCAIS' }, { previousSchool: 'EPP Tanambao', previousSystem: 'MALGACHE' }]);
  assert.deepEqual(dir[0], { name: 'Le Petit Prince', count: 2, system: 'FRANCAIS' });
  assert.equal(knownSchool(dir, 'LE PETIT PRINCE').system, 'FRANCAIS');
  assert.equal(knownSchool(dir, 'Inconnue'), null);
  const base = { lastName: 'A', firstName: 'B', birthDate: '2010-01-01', nationalities: ['MG'], cls: '2de', guardians: [{ name: 'X', phone: '+261 34 00 000 00', payer: true }], previousSchool: 'Le Petit Prince' };
  assert.ok(vp(base).some((e) => /système/.test(e)));
  assert.ok(vp({ ...base, previousSystem: 'FRANCAIS' }).some((e) => /brevet/.test(e)));
  assert.deepEqual(vp({ ...base, previousSystem: 'FRANCAIS', dnb: 'OBTENU' }), []);
});

import { toBill, billAmount, settleBill } from '../src/rules/library.js';
test('bibliothèque : livre non rendu après 30 jours facturé au prix du livre, réglé avec un reçu', () => {
  const books = [{ id: 'k1', price: 30000, copies: [{ code: 'ROM-0001' }] }, { id: 'k2', copies: [{ code: 'ROM-0002' }] }];
  const loans = [{ id: 'a', code: 'ROM-0001', kind: 'ELEVE', due: '2026-10-08' }, { id: 'b', code: 'ROM-0002', kind: 'ELEVE', due: '2026-10-20' }, { id: 'c', code: 'ROM-0002', kind: 'ELEVE', due: '2026-10-01', returnedOn: '2026-10-02' }];
  assert.deepEqual(toBill(loans, '2026-10-13').map((l) => l.id), ['a']);
  assert.equal(billAmount(loans[0], books), 30000);
  assert.equal(billAmount(loans[1], books), null);
  assert.ok(settleBill(loans[0], '123').error);
  const r = settleBill(loans[0], 'ANX-TMV-00300', '2026-10-13');
  assert.equal(toBill([r.loan], '2026-10-13').length, 0);
});

import { editItem, usages, consume as useItem } from '../src/rules/inventory.js';
test('inventaire : corriger une fiche, utilisations de la trousse visibles', () => {
  const it = { id: 'i1', name: 'Pansements', qty: 20, broken: 0, log: [] };
  const e = editItem(it, { name: 'Pansements (boîte)', qty: 18 }, 'Direction', '2026-10-13T10:00');
  assert.equal(e.qty, 18);
  assert.equal(e.log[0].kind, 'CORRECTION');
  assert.throws(() => editItem({ ...it, broken: 3 }, { qty: 2 }, 'x', 'y'), /cassé/);
  const used = useItem(it, 2, 'Mme Hanta', '2026-10-13T11:00', 'RAZAKA Feno — genou écorché');
  assert.equal(used.qty, 18);
  assert.deepEqual(usages([used]).map((u) => [u.item, u.n, u.by]), [['Pansements', 2, 'Mme Hanta']]);
});

import { byService } from '../src/rules/activity.js';
test('journal : regroupé par service, tous les enseignants ensemble', () => {
  const e = (who, role, kind) => ({ who, role, kind, at: '2026-10-13T08:00', text: 'x' });
  const g = byService([e('Mme Ranaivo', 'ENSEIGNANT', 'ABSENCE'), e('M. Rasolo', 'ENSEIGNANT', 'OUBLI'), e('M. Be (CPE)', 'VIE_SCOLAIRE', 'COLLE'), e('Direction', 'DIRECTION', 'OBJET')]);
  assert.deepEqual(g.map((x) => [x.label, x.list.length]), [['Direction', 1], ['CPE', 1], ['Enseignants', 2]]);
  assert.deepEqual(g[2].people, ['Mme Ranaivo', 'M. Rasolo']);
  assert.deepEqual(g[2].kinds, { ABSENCE: 1, OUBLI: 1 });
});

import { colleSlotError, colleOverlap, nextColleSlot, upcomingColleSessions, setSaturdayColles } from '../src/rules/discipline.js';
test('colles : mercredi après-midi (samedi matin si la Direction l\'active), jamais en même temps, successives', () => {
  assert.match(colleSlotError('2026-10-24T08:00', 2), /mercredi après-midi \(13h–17h\)\.$/); // samedi fermé par défaut
  setSaturdayColles(true);
  assert.equal(colleSlotError('2026-10-21T13:00', 1), null); // mercredi
  assert.equal(colleSlotError('2026-10-24T08:00', 2), null); // samedi
  assert.match(colleSlotError('2026-10-22T13:00', 1), /mercredi après-midi/); // jeudi
  assert.match(colleSlotError('2026-10-21T10:00', 1), /entre 13h00 et 17h00/);
  assert.match(colleSlotError('2026-10-21T16:00', 2), /entre 13h00 et 17h00/);
  const colles = [{ student: 'A', kind: 'COLLE', hours: 1, when: '2026-10-21T13:00', status: 'A_FAIRE', reason: 'CPE' }];
  assert.ok(colleOverlap('A', colles, '2026-10-21T13:00', 1));
  assert.equal(colleOverlap('A', colles, '2026-10-21T14:00', 1), null);
  assert.equal(colleOverlap('B', colles, '2026-10-21T13:00', 1), null);
  assert.equal(nextColleSlot('A', colles, 1, '2026-10-20'), '2026-10-21T14:00'); // à la suite
  assert.equal(nextColleSlot('A', [...colles, { student: 'A', kind: 'COLLE', hours: 2, when: '2026-10-21T14:00', status: 'A_FAIRE' }, { student: 'A', kind: 'COLLE', hours: 1, when: '2026-10-21T16:00', status: 'A_FAIRE' }], 1, '2026-10-20'), '2026-10-24T08:00');
  assert.match(colleErrors({ kind: 'COLLE', hours: 1, when: '2026-10-21T13:00', student: 'A', colles }).join(' '), /Proposé : 2026-10-21 à 14h00/);
  assert.deepEqual(upcomingColleSessions([...colles, { student: 'B', kind: 'COLLE', hours: 2, when: '2026-10-21T13:00', status: 'A_FAIRE' }], '2026-10-20'),
    [{ day: '2026-10-21', students: 2, hours: 3, from: '13:00', to: '15:00' }]);
  setSaturdayColles(false);
  assert.equal(nextColleSlot('A', [...colles, { student: 'A', kind: 'COLLE', hours: 2, when: '2026-10-21T14:00', status: 'A_FAIRE' }, { student: 'A', kind: 'COLLE', hours: 1, when: '2026-10-21T16:00', status: 'A_FAIRE' }], 1, '2026-10-20'), '2026-10-28T13:00'); // mercredi suivant
});

import { lateOutcome, tally as tally2 } from '../src/rules/attendance.js';
test('retard de plus de 10 min : absent pour l\'heure, entre à l\'heure pleine suivante', () => {
  assert.deepEqual(lateOutcome({ start: '07:00', end: '09:00' }, 10), { kind: 'RETARD', minutes: 10 });
  assert.deepEqual(lateOutcome({ start: '07:00', end: '09:00' }, 12), { kind: 'ABSENCE', from: '07:00', to: '08:00', enterAt: '08:00', nextCourse: false });
  assert.deepEqual(lateOutcome({ start: '10:00', end: '11:00' }, 15), { kind: 'ABSENCE', from: '10:00', to: '11:00', nextCourse: true });
  const t = tally2(['A', 'B', 'C'], { A: { status: 'R', minutes: 5 }, B: { status: 'R', minutes: 15 } });
  assert.deepEqual([t.present, t.absent, t.late], [1, ['B'], ['A']]);
});

import { catalogue, addToCatalogue, setForStudents, engagementLabels as eLab, attestationLabels as aLab } from '../src/rules/engagements.js';
test('engagements : catalogue de l\'école (ajout, masquage) et saisie groupée', () => {
  const r = addToCatalogue([], { label: 'Parrain / marraine d\'un nouvel élève', kind: 'ENGAGEMENT' });
  const a = addToCatalogue(r.custom, { label: 'Initiation au secourisme', kind: 'ATTESTATION' });
  assert.ok(addToCatalogue(a.custom, { label: 'parrain / marraine d\'un nouvel élève' }).error);
  const [parrain, secours] = a.custom.map((c) => c.id);
  assert.deepEqual(eLab(['DELEGUE', parrain, secours], 'F', a.custom), ['Déléguée de classe', 'Parrain / marraine d\'un nouvel élève']);
  assert.deepEqual(aLab([secours, 'ASSR1'], a.custom), ['Initiation au secourisme', 'Sécurité routière niveau 1 (programme ASSR 1)']);
  assert.ok(catalogue([{ id: 'ASSR2', builtin: true, hidden: true }]).find((x) => x.id === 'ASSR2').hidden);
  const m = setForStudents({ A: ['ASSR1'] }, 'ASSR2', ['A', 'B', 'C'], true);
  assert.deepEqual(m, { A: ['ASSR1', 'ASSR2'], B: ['ASSR2'], C: ['ASSR2'] });
  assert.deepEqual(setForStudents(m, 'ASSR2', ['B'], false).B, []);
});

import { followUpErrors, evaluateFollowUp, followUpReport } from '../src/rules/followup.js';
test('suivis individuels : conditions, alerte, contact extérieur avec accord des parents', () => {
  const f = { student: 'A', kind: 'CONTRAT', referent: 'Direction', conditions: { maxUnjustified: 0, maxLates: 2, minAverage: 12, maxMeasures: '' }, contact: { name: 'Président du club', parentConsent: false } };
  assert.match(followUpErrors(f).join(' '), /accord écrit des parents/);
  assert.deepEqual(followUpErrors({ ...f, contact: { ...f.contact, parentConsent: true } }), []);
  const ok = evaluateFollowUp(f, { unjustified: 0, lates: 1, average: 13.2, measures: 3 });
  assert.equal(ok.status, 'OK');
  assert.equal(ok.checks.length, 3);
  const bad = evaluateFollowUp(f, { unjustified: 1, lates: 3, average: 11.5, measures: 0 });
  assert.equal(bad.status, 'ALERTE');
  assert.deepEqual(bad.failed.map((x) => x.id), ['maxUnjustified', 'maxLates', 'minAverage']);
  assert.match(followUpReport(f, { unjustified: 1, lates: 3, average: 11.5, measures: 0 }, bad, 'octobre'), /✗ Moyenne générale : 11,5 \(au moins 12\)/);
});

import { orderSubjects, moveSubject } from '../src/rules/bulletin.js';
test('bulletin : ordre des matières fixé par la Direction', () => {
  const rows = ['EPS', 'Mathématiques', 'Français', 'Anglais'].map((label) => ({ label }));
  // un ancien ordre enregistré ne remplace plus l'ordre de l'école
  assert.deepEqual(orderSubjects(rows, ['EPS', 'mathematiques', 'Français']).map((r) => r.label), ['Français', 'Anglais', 'Mathématiques', 'EPS']);
  assert.deepEqual(orderSubjects(rows, []).map((r) => r.label), ['Français', 'Anglais', 'Mathématiques', 'EPS']); // sans réglage : ordre de l'école
  assert.deepEqual(moveSubject(['A', 'B', 'C'], 'C', -1), ['A', 'C', 'B']);
  assert.deepEqual(moveSubject(['A', 'B', 'C'], 'A', -1), ['A', 'B', 'C']);
});

import { withdrawalStatus, counted, pendingWithdrawals } from '../src/cashStore.js';
test('prélèvement Direction : direct si c\'est elle qui saisit, sinon à confirmer par elle', () => {
  assert.equal(withdrawalStatus({ role: 'DIRECTION', accountName: 'Directrice adjointe', who: 'Directrice adjointe' }), 'VALIDE');
  assert.equal(withdrawalStatus({ role: 'DIRECTION', accountName: 'Cheffe d\'établissement', who: 'Directrice adjointe' }), 'A_VALIDER');
  assert.equal(withdrawalStatus({ role: 'BUREAU', accountName: undefined, who: 'Cheffe d\'établissement' }), 'A_VALIDER');
  const m = [{ id: 1, amount: 10 }, { id: 2, status: 'A_VALIDER', withdrawnBy: 'Directrice adjointe' }, { id: 3, status: 'VALIDE' }, { id: 4, status: 'REFUSE' }];
  assert.deepEqual(counted(m).map((x) => x.id), [1, 3]);
  assert.deepEqual(pendingWithdrawals(m, 'Directrice adjointe').map((x) => x.id), [2]);
});

import { manualDraftErrors, manualTitle, isObsolete } from '../src/rules/manuals.js';
test('manuels : désignation facultative, photocopie avec reliure et impression, programme 2019 à 2026', () => {
  const d = { subject: 'Mathématiques', level: '4e', editor: 'Hachette', programYear: '2023', price: 25000, replacementPrice: 60000, returnable: true, kind: 'ORIGINAL', qty: 10, title: '' };
  assert.deepEqual(manualDraftErrors(d), []);
  assert.equal(manualTitle(d), 'Mathématiques 4e');
  assert.match(manualDraftErrors({ ...d, kind: 'PHOTOCOPIE' }).join(' '), /reliure/);
  assert.deepEqual(manualDraftErrors({ ...d, kind: 'PHOTOCOPIE', binding: 'RELIURE', print: 'NB' }), []);
  assert.match(manualDraftErrors({ ...d, programYear: '2016', editor: '' }).join(' '), /éditeur.*année|année.*éditeur/s);
  assert.ok(isObsolete({ programYear: 2016 }));
  assert.ok(!isObsolete({ programYear: 2019 }));
});

import { weekLetter, plannedSessions as planned } from '../src/rules/teachingHours.js';
test('emploi du temps : semaines A et B (calendrier de l\'école, ou vacances non comptées)', () => {
  const school = { calendar: [{ id: 'v', start: '2026-10-19', end: '2026-10-31', kind: 'VACANCES' }], timetable: { weekAStart: '2026-08-31' } };
  // calendrier 2026-2027 de l'école : l'alternance continue pendant les vacances
  assert.equal(weekLetter('2026-09-01', school), 'A');
  assert.equal(weekLetter('2026-09-08', school), 'B');
  assert.equal(weekLetter('2026-10-13', school), 'A');
  assert.equal(weekLetter('2026-10-20', school), 'B'); // vacances (semaine B)
  assert.equal(weekLetter('2026-11-03', school), 'B');
  assert.equal(weekLetter('2027-06-29', school), 'B');
  const settings = { calendar: [{ id: 'v', start: '2026-10-24', end: '2026-11-08', kind: 'VACANCES' }], timetable: { weekAStart: '2026-09-07', skipHolidays: true } };
  assert.equal(weekLetter('2026-09-08', settings), 'A');
  assert.equal(weekLetter('2026-09-15', settings), 'B');
  assert.equal(weekLetter('2026-10-20', settings), 'A'); // 7 semaines de classe plus tard
  assert.equal(weekLetter('2026-11-10', settings), 'B'); // les deux semaines de vacances ne comptent pas
  const slots = [{ id: 'es1', weekday: 2, start: '08:00', end: '10:00', week: 'A' }, { id: 'es2', weekday: 2, start: '08:00', end: '10:00', week: 'B' }];
  assert.deepEqual(planned(slots, '2026-09-07', '2026-09-20', settings).map((x) => `${x.date}:${x.slotId}`), ['2026-09-08:es1', '2026-09-15:es2']);
});

import { parseTimetable, normalizeClass as ttClass, normalizeSubject, hoursByClass, timetableSheet } from '../src/rules/timetableImport.js';
test('import de l\'emploi du temps : format de l\'école, abréviations, semaines A/B, contrôles', () => {
  assert.equal(ttClass('1e G'), '1re Générale');
  assert.equal(ttClass('Tle STMG'), 'Terminale STMG');
  assert.equal(ttClass('2nde'), '2de');
  assert.equal(ttClass('1ère STMG'), '1re STMG');
  assert.equal(ttClass('CM2'), null);
  assert.deepEqual(normalizeSubject('E.S. SVT'), { subject: 'Enseignement scientifique', part: 'SVT' });
  assert.equal(normalizeSubject('Spé Maths').subject, 'Spécialité Mathématiques');
  assert.equal(normalizeSubject('HGE').subject, 'Histoire-Géographie');
  const row = (line, Jour, Classe, c, Matière, Enseignant, Salle = '-', Semaine = '') => ({ line, Jour, Classe, 'Créneau Horaire': c, Matière, Enseignant, Salle, Semaine });
  const r = parseTimetable([
    row(2, 'Lundi', '1e G', '07:30-09:30', 'E.S. P-C', 'Prof A', '-', 'Semaine A'),
    row(3, 'Lundi', '1e G', '07:30-09:30', 'E.S. SVT', 'Prof B', '-', 'Semaine B'),
    row(4, 'Lundi', '3e', '08:00-09:00', 'Maths', 'Prof A'),
    row(5, 'Jeudi', 'CM2', '08:00-09:00', 'Maths', 'Prof C'),
    row(6, 'Vendredi', '4e', '10:00-09:00', 'HGE', 'Prof D'),
    { line: 7, Jour: '', Classe: '', 'Créneau Horaire': ' ', Matière: '', Enseignant: '' },
    row(9, 'Lundi', 'Tle G', '13:30-15:30', 'Spé P-C', 'Prof F'),
    row(10, 'Lundi', 'Tle G', '13:30-15:30', 'Spé SVT', 'Prof G'), // spécialités en groupes : pas d'alerte
    row(11, 'Lundi', 'Tle G', '14:00-15:00', 'Philosophie', 'Prof E'),
    { line: 8, Classe: 'Tle G', Jour: 'Mardi', Début: '13:30', Fin: '15:30', Matière: 'Philosophie', Professeur: 'Prof E', Salle: 'Salle 4' },
  ]);
  assert.equal(r.slots.length, 7);
  assert.equal(r.ignored, 1);
  assert.equal(r.errors.length, 2);
  assert.match(r.errors[0], /Ligne 5 : classe « CM2 » inconnue/);
  assert.match(r.errors[1], /finit avant de commencer/);
  assert.deepEqual(r.slots.map((s) => s.week ?? '-'), ['A', 'B', '-', '-', '-', '-', '-']);
  assert.equal(r.slots.find((s) => s.line === 8).room, 'Salle 4');
  assert.equal(r.warnings.length, 3); // Prof A (1re G sem. A et 3e) ; philosophie pendant chacune des deux spécialités
  assert.match(r.warnings[0], /Prof A a deux cours en même temps/);
  assert.ok(!r.warnings.some((w) => /Spécialité Physique-Chimie, Spécialité SVT/.test(w)));
  assert.deepEqual(hoursByClass(r.slots)['1re Générale'], { A: 2, B: 2 });
  assert.equal(timetableSheet({ Instructions: [['Comment']], 'EDT à importer': [['Jour', 'Classe', 'Matière']] })[0][0], 'Jour');
});

import { checkAgainstAssignments } from '../src/rules/timetableImport.js';
import { ASSIGNMENTS, teachersOf, teacherSummary } from '../src/data/staffAssignments.js';
test('enseignements de l\'école et contrôle de l\'emploi du temps', () => {
  assert.deepEqual(teachersOf('Enseignement scientifique', '1re Générale'), ['M. Cèdre', 'Mme Verveine']);
  assert.deepEqual(teachersOf('EMC', '6e'), ['Mme Bruyère']);
  assert.match(teacherSummary('Mme Capucine'), /SES \(2de\).*Économie \(1re STMG, Terminale STMG\)/);
  const slot = (line, teacherId, subject, cls) => ({ line, teacherId, subject, cls });
  const w = checkAgainstAssignments([
    slot(2, 'M. Cèdre', 'Spécialité Physique-Chimie', 'Terminale Générale'), // spé ↔ physique-chimie : ok
    slot(3, 'Mme Capucine', 'Droit et économie', 'Terminale STMG'), // Eco-Droit ↔ économie / droit : ok
    slot(4, 'Mme Orchidée', 'Anglais — ETLV', 'Terminale STMG'), // ETLV ↔ anglais : ok
    slot(5, 'M. Acacia', 'Mathématiques', '3e'), // pas dans ses enseignements (il a la 2de et la 1re STMG)
    slot(6, 'Mme Inconnue', 'Arts plastiques', '6e'),
  ], ASSIGNMENTS);
  assert.equal(w.length, 2);
  assert.match(w[0], /M\. Acacia : Mathématiques en 3e ne figure pas/);
  assert.match(w[1], /Mme Inconnue n'est pas dans la liste/);
  assert.equal(checkAgainstAssignments([slot(7, 'Mme Violette', 'Arts plastiques', '5e'), slot(8, 'Mme Marguerite', 'Parcours d\'ouverture', '2de'), slot(9, 'M. Acacia', 'Mathématiques', '2de')], ASSIGNMENTS).length, 0);
});

import { gridMarks, rowPos, layoutLanes, shortSubject, subjectColor, markLabel } from '../src/rules/timetableGrid.js';
test('grille d\'emploi du temps : repères de l\'école, voies côte à côte, libellés courts', () => {
  const marks = gridMarks();
  assert.equal(marks.length, 21);
  assert.equal(rowPos('09:45', marks), 6);
  assert.equal(rowPos('10:15', marks), 7);
  assert.equal(rowPos('07:15', marks), 0.5);
  assert.equal(markLabel('09:45'), '9h45');
  assert.equal(gridMarks([{ start: '06:30', end: '17:45' }])[0], '06:30');
  assert.equal(gridMarks([{ start: '06:30', end: '17:45' }]).at(-1), '18:00');
  const lanes = layoutLanes([
    { id: 'a', start: '13:30', end: '15:30' }, { id: 'b', start: '15:00', end: '17:00' }, { id: 'c', start: '07:30', end: '09:30' },
  ]);
  assert.deepEqual(lanes.map((x) => `${x.id}:${x.lane}/${x.lanes}`), ['c:0/1', 'a:0/2', 'b:1/2']);
  assert.equal(shortSubject({ subject: 'Spécialité Mathématiques' }), 'Spé Maths');
  assert.equal(shortSubject({ subject: 'Enseignement scientifique', part: 'P-C' }), 'E.S. P-C');
  assert.equal(shortSubject({ subject: 'Histoire-Géographie' }), 'HGE');
  assert.equal(subjectColor({ subject: 'Spécialité SVT' }), subjectColor({ subject: 'Enseignement scientifique', part: 'SVT' }));
  assert.notEqual(subjectColor({ subject: 'Mathématiques' }), subjectColor({ subject: 'Français' }));
});

import { dayCourses, nowNext } from '../src/rules/timetableGrid.js';
test('la journée d\'une classe : bonne semaine, changements, maintenant et ensuite', () => {
  const settings = { calendar: [], timetable: { weekAStart: '2026-08-31' } };
  const slots = [
    { id: 's1', cls: '1re STMG', weekday: 2, start: '07:30', end: '09:30', subject: 'Management', teacherId: 'p1' },
    { id: 's2', cls: '1re STMG', weekday: 2, start: '09:45', end: '11:15', subject: 'Français', teacherId: 'p2' },
    { id: 's3', cls: '1re STMG', weekday: 2, start: '13:00', end: '14:30', subject: 'Espagnol', teacherId: 'p3', week: 'B' },
    { id: 's4', cls: '1re STMG', weekday: 2, start: '15:30', end: '17:00', subject: 'Mathématiques', teacherId: 'p4' },
  ];
  // mardi 13 octobre 2026 : semaine A → pas d'espagnol (semaine B)
  const changes = [{ id: 'c1', type: 'ANNULE', cls: '1re STMG', subject: 'Mathématiques', date: '2026-10-13', start: '15:30', end: '17:00' }];
  const day = dayCourses(slots, '1re STMG', '2026-10-13', settings, changes);
  assert.deepEqual(day.map((c) => `${c.subject}${c.status ? `:${c.status}` : ''}`), ['Management', 'Français', 'Mathématiques:ANNULE']);
  assert.deepEqual([nowNext(day, '10:20').now?.subject, nowNext(day, '10:20').next?.subject], ['Français', undefined]);
  assert.equal(nowNext(day, '09:35').next.subject, 'Français');
  assert.equal(dayCourses(slots, '1re STMG', '2026-10-20', settings).length, 4); // semaine B
});

import { pushPlan, needsEmail, isQuiet } from '../src/rules/pushPolicy.js';
test('notifications sur le téléphone : urgent tout de suite, heures calmes, regroupement, e-mail de secours', () => {
  const items = [
    { id: 'u1', level: 'URGENT', kind: 'SOIN', child: 'Aina', text: 'Aina est à l\'infirmerie' },
    ...[1, 2, 3].map((k) => ({ id: `n${k}`, level: 'IMPORTANT', kind: 'NOTE', child: 'Aina', text: `note ${k}` })),
    { id: 'n4', level: 'IMPORTANT', kind: 'NOTE', child: 'Toky', text: 'note' },
    { id: 'a1', level: 'INFO', kind: 'ANNONCE', text: 'Sortie au musée' },
  ];
  assert.ok(isQuiet('21:15') && isQuiet('06:59') && !isQuiet('07:00'));
  const night = pushPlan(items, '21:15');
  assert.deepEqual(night.send.map((n) => n.id), ['u1']);
  assert.equal(night.held.length, 5);
  const day = pushPlan(items, '17:30');
  assert.deepEqual(day.send.map((n) => n.text), ['Aina est à l\'infirmerie', '3 nouvelles notes pour Aina', 'note', 'Sortie au musée']);
  assert.deepEqual(day.send[1].ids, ['n1', 'n2', 'n3']);
  assert.equal(needsEmail({ level: 'URGENT', sentAt: '2026-10-13T08:00' }, '2026-10-13T10:00'), true);
  assert.equal(needsEmail({ level: 'URGENT', sentAt: '2026-10-13T08:00', openedAt: '2026-10-13T08:05' }, '2026-10-13T10:00'), false);
  assert.equal(needsEmail({ level: 'IMPORTANT', sentAt: '2026-10-13T08:00' }, '2026-10-13T09:30'), false);
  assert.equal(needsEmail({ level: 'INFO', sentAt: '2026-10-13T08:00' }, '2026-10-13T12:00'), false);
});

import { findStudents, searchAll } from '../src/rules/search.js';
test('recherche : élèves sans accents ni majuscules, actions et écrans accessibles seulement', () => {
  const list = [{ name: 'RAMAROSON Fitia', cls: '1re STMG' }, { name: 'RASOA Lova', cls: '6e' }, { name: 'RAKOTO Héry', cls: '6e' }];
  assert.deepEqual(findStudents('fitia', list).map((s) => s.name), ['RAMAROSON Fitia']);
  assert.deepEqual(findStudents('hery', list).map((s) => s.name), ['RAKOTO Héry']);
  assert.equal(findStudents('6e', list).length, 2);
  assert.deepEqual(findStudents('  ', list), []);
  const items = [{ id: 'eleves', label: 'Élèves' }, { id: 'vs', label: 'Absences, retards et punitions' }];
  const r = searchAll('certificat fitia', items, (q) => findStudents(q, list));
  assert.deepEqual(r.map((x) => `${x.type}:${x.id}:${x.label}`), ['ACTION:eleves:Certificat de scolarité (ouvrir l\'élève)', 'STUDENT:eleves:RAMAROSON Fitia']);
  assert.equal(searchAll('fitia', [{ id: 'student-file', label: 'Fil de l\'élève' }], (q) => findStudents(q, list))[0].id, 'student-file'); // enseignant
  assert.equal(searchAll('encaisser', items).length, 0); // la caisse n'est pas dans ses écrans
  assert.deepEqual(searchAll('absences', items).map((x) => x.id), ['vs', 'vs']);
});

import { coveringFor } from '../src/delegationStore.js';
test('remplacement : les alertes de la personne absente vont à sa remplaçante, ce jour-là seulement', () => {
  const all = { VIE_SCOLAIRE: { to: 'BUREAU', day: '2026-10-13' } };
  assert.deepEqual(coveringFor('BUREAU', '2026-10-13', all), ['VIE_SCOLAIRE']);
  assert.deepEqual(coveringFor('BUREAU', '2026-10-14', all), []);
  assert.deepEqual(coveringFor('VIE_SCOLAIRE', '2026-10-13', all), []);
});

import { familyRequestErrors, justificationState, timeLeftLabel } from '../src/rules/attendance.js';
test('justification par la famille : motif, délai de 24 h, en attente de la vie scolaire', () => {
  const a = { id: 'x', date: '2026-10-13', kind: 'ABSENCE', slot: '13h00–15h00', justified: false };
  assert.equal(timeLeftLabel(a, '2026-10-13T18:30'), 'il reste 18 h');
  assert.equal(timeLeftLabel(a, '2026-10-14T12:30'), 'il reste 30 min');
  assert.deepEqual(familyRequestErrors(a, { reason: 'Maladie' }, '2026-10-13T18:30'), []);
  assert.equal(familyRequestErrors(a, { reason: 'Autre', note: ' ' }, '2026-10-13T18:30').length, 1);
  assert.match(familyRequestErrors(a, { reason: 'Maladie' }, '2026-10-14T13:00')[0], /délai de 24 h \(jours de classe\) est dépassé/);
  const sent = { ...a, request: { reason: 'Maladie', at: '2026-10-13T18:31' } };
  assert.equal(justificationState(sent, '2026-10-15T09:00').status, 'EN_ATTENTE'); // déposée à temps : jamais « non justifiée » en attendant
  assert.equal(justificationState({ ...sent, request: { ...sent.request, refused: { why: 'pas de certificat' } } }, '2026-10-15T09:00').status, 'NON_JUSTIFIEE');
  assert.equal(familyRequestErrors(sent, { reason: 'Maladie' }, '2026-10-13T19:00').length, 1);
});

import { atWork, nextOpening, openingLabel } from '../src/rules/workHours.js';
test('horaires de travail : pas de réponse en dehors, message lu à la reprise', () => {
  const s = { ...DEFAULT_SETTINGS, calendar: [{ id: 'v', kind: 'VACANCES', start: '2026-10-19', end: '2026-10-31' }] };
  assert.equal(atWork('2026-10-13T10:00', s), true);
  assert.equal(atWork('2026-10-13T18:30', s), false);
  assert.equal(atWork('2026-10-14T14:00', s), false); // mercredi après-midi
  assert.equal(nextOpening('2026-10-13T18:30', s), '2026-10-14T07:00');
  assert.equal(nextOpening('2026-10-13T06:15', s), '2026-10-13T07:00');
  assert.equal(nextOpening('2026-10-16T19:00', s), '2026-11-02T07:00'); // vendredi soir avant les vacances
  assert.equal(openingLabel('2026-11-02T07:00'), 'lundi 2 novembre à 7h');
});

import { pulse, trend, periodRange, upcoming } from '../src/rules/schoolPulse.js';
test('l\'école sur 7 ou 30 jours : période, période précédente, évolution, à venir', () => {
  assert.deepEqual(periodRange('2026-10-13', 7), { from: '2026-10-07', to: '2026-10-13', prevFrom: '2026-09-30', prevTo: '2026-10-06' });
  const abs = [{ date: '2026-10-13', kind: 'ABSENCE' }, { date: '2026-10-08', kind: 'ABSENCE' }, { date: '2026-10-08', kind: 'RETARD' }, { date: '2026-10-01', kind: 'ABSENCE' }, { date: '2026-09-01', kind: 'ABSENCE' }];
  const p = pulse({ absences: { list: abs, date: (x) => x.date, keep: (x) => x.kind === 'ABSENCE' }, soins: { list: [{ at: '2026-10-12T10:00' }], date: (x) => x.at } }, '2026-10-13', 7);
  assert.deepEqual(p.absences, { now: 2, before: 1 });
  assert.equal(trend(p.absences), '+1');
  assert.equal(trend({ now: 1, before: 3 }), '−2');
  assert.equal(trend(p.soins), '+1');
  assert.equal(pulse({ a: { list: abs, date: (x) => x.date } }, '2026-10-13', 30).a.now, 4);
  const ev = [{ id: 'x', date: '2026-10-20' }, { id: 'y', date: '2026-10-10' }, { id: 'z', date: '2026-10-10', end: '2026-10-15' }, { id: 'w', date: '2026-12-20' }];
  assert.deepEqual(upcoming(ev, '2026-10-13').map((e) => e.id), ['z', 'x']);
});

import { examResult as mockResult } from '../src/rules/mockExam.js';
test('examen blanc : une épreuve pas encore prête n\'est ni manquante ni comptée', () => {
  const parts = [{ id: 'FR_ECRIT', label: 'Français écrit', coef: 5 }, { id: 'FR_ORAL', label: 'Français oral', coef: 5 }, { id: 'MATHS', label: 'Mathématiques', coef: 2 }];
  const marks = { FR_ECRIT: 12, MATHS: 15 };
  const all = mockResult(parts, marks);
  assert.equal(all.complete, false);
  assert.deepEqual(all.missing, ['Français oral']);
  const r = mockResult(parts, marks, ['FR_ORAL']);
  assert.equal(r.complete, true);
  assert.equal(r.totalCoef, 7);
  assert.equal(r.average, 12.86);
  assert.deepEqual(r.skipped, ['Français oral']);
});

import { rephrase, checkAppreciation as checkApp } from '../src/rules/appreciation.js';
test('appréciations : reformuler le texte du professeur (3e personne), tutoiement autorisé par la Direction', () => {
  assert.equal(rephrase('tu as fait des progrès. Continue ainsi', 'Aina'), 'Aina a fait des progrès. Aina doit continuer ainsi.');
  assert.equal(rephrase('Ton travail est sérieux et tu montres de l\'intérêt.', 'Toky'), 'Son travail est sérieux et Toky montre de l\'intérêt.');
  const t = 'Tu travailles bien en classe. Tes résultats sont solides.';
  assert.ok(checkApp(t).errors.some((e) => e.rule === 'TUTOIEMENT'));
  assert.ok(!checkApp(t, { tutoiement: true }).errors.some((e) => e.rule === 'TUTOIEMENT'));
});

import { currentStep, stepErrors, sheetKind, ranksLabel } from '../src/rules/orientationSheet.js';
import { couponsUsed, ABSENCE_COUPONS } from '../src/rules/attendance.js';

test('fiches d\'orientation : 2de et Terminale, étape en cours, ce qui manque', () => {
  assert.equal(sheetKind('2de'), '2DE');
  assert.equal(sheetKind('Terminale STMG'), 'TLE');
  assert.equal(sheetKind('1re STMG'), null);
  assert.deepEqual([currentStep('2DE', {}).key, currentStep('2DE', {}).who], ['t1Wish', 'ELEVE']);
  assert.equal(currentStep('2DE', { t1Wish: {} }), null); // la suite se fait sur papier
  assert.ok(stepErrors('t1Wish', { ranks: [] })[0].includes('voie'));
  assert.equal(currentStep('TLE', { intentions: {}, council: {} }), null);
  assert.ok(stepErrors('t2Request', { ranks: [] })[0].includes('voie'));
  assert.ok(stepErrors('t2Council', { asked: ['G', 'STMG'], G: 'FAVORABLE' })[0].includes('STMG'));
  assert.deepEqual(stepErrors('t3Council', { asked: ['G'], G: 'OUI' }), []);
  assert.ok(stepErrors('answer', { accept: false, contact: ' ' })[0].includes('entretien'));
  assert.equal(stepErrors('intentions', { formations: [{ name: 'BTS MCO' }, { name: 'a' }, { name: 'b' }], cities: [''] }).length, 1); // 3 villes
  assert.equal(ranksLabel(['STMG', 'G']), '1. STMG, 2. Générale');
});

test('passeport : 12 coupons d\'absence par an (une justification de la famille = un coupon)', () => {
  assert.equal(ABSENCE_COUPONS, 12);
  const att = [{ student: 'A', kind: 'ABSENCE', request: {} }, { student: 'A', kind: 'RETARD', request: {} }, { student: 'A', kind: 'ABSENCE' }, { student: 'B', kind: 'ABSENCE', request: {} }];
  assert.equal(couponsUsed(att, 'A'), 1);
});

// Reprise des paiements déjà reçus (onglet 7 du modèle)
import { articleKeys, readDate, readAmount, parsePayments } from '../src/rules/paymentsImport.js';
test('paiements repris : libellés, dates, montants, lignes à corriger', () => {
  assert.deepEqual(articleKeys('Frais de scolarité septembre et octobre'), ['ECO-09', 'ECO-10']);
  assert.deepEqual(articleKeys('Réinscription + fascicule'), ['REINSCRIPTION', 'FASCICULE']);
  assert.deepEqual(articleKeys('Inscription'), ['INSCRIPTION']);
  assert.deepEqual(articleKeys('Frais de scolarité'), ['ECO-?']);
  assert.deepEqual(articleKeys('Tee-shirt scolaire'), ['ART:tee-shirt scolaire']);
  assert.equal(readDate('5/9/2026'), '2026-09-05');
  assert.equal(readDate('46270'), '2026-09-05');
  assert.equal(readAmount('450 000'), 450000);
  assert.equal(readAmount('abc'), null);
  const key = (r) => r['Nom de l\'élève'].toUpperCase();
  const rows = [
    { line: 3, 'Nom de l\'élève': 'Rabe Lova', Article: 'Frais de scolarité septembre', 'Montant (Ar)': '420000', Date: '05/09/2026', Mode: 'espèces', 'N° de reçu': '12' },
    { line: 4, 'Nom de l\'élève': 'Rabe Lova', Article: 'Fascicule', 'Montant (Ar)': '80000', Date: '06/09/2026', Mode: 'Chèque' },
    { line: 5, 'Nom de l\'élève': 'Inconnu X', Article: 'Fascicule', 'Montant (Ar)': '80000', Date: '06/09/2026' },
    { line: 6, 'Nom de l\'élève': 'Rabe Lova', Article: 'Frais de scolarité', 'Montant (Ar)': '', Date: 'hier' },
  ];
  const r = parsePayments(rows, key, new Set(['RABE LOVA']));
  assert.deepEqual(r.paid['RABE LOVA'], ['ECO-09', 'FASCICULE']);
  assert.equal(r.movements.length, 2);
  assert.equal(r.movements[0].journal, 'ECOLAGE');
  assert.equal(r.movements[0].method, 'Espèces — reçu n° 12');
  assert.equal(r.movements[1].journal, 'FRAIS_ANNEXES');
  assert.equal(r.errors.length, 2);
  assert.match(r.errors[1], /mois de scolarité.*montant.*date/);
});

// Bonus / malus du professeur sur la moyenne de sa matière
import { adjustedAverage, adjustmentErrors } from '../src/rules/grading.js';
test('bonus / malus : borné entre 0 et 20, demi-points, ± 2 au plus, motif obligatoire', () => {
  assert.equal(adjustedAverage(12.25, { points: 1, reason: 'Participation' }), 13.25);
  assert.equal(adjustedAverage(19.5, { points: 2, reason: 'x' }), 20);
  assert.equal(adjustedAverage(0.5, { points: -1, reason: 'x' }), 0);
  assert.equal(adjustedAverage(null, { points: 1 }), null);
  assert.equal(adjustedAverage(11, undefined), 11);
  assert.deepEqual(adjustmentErrors({ points: 0.5, reason: 'Oral' }), []);
  assert.equal(adjustmentErrors({ points: 3, reason: 'x' }).length, 1);
  assert.equal(adjustmentErrors({ points: 0.3, reason: 'x' }).length, 1);
  assert.equal(adjustmentErrors({ points: -1, reason: ' ' }).length, 1);
});

// Motifs légitimes (service-public.fr) ; justificatif obligatoire à partir de 3 jours d'absence d'affilée
import { absenceStreak, JUSTIFY_REASONS } from '../src/rules/attendance.js';
test('absences : motifs légitimes, 3 jours d\'affilée → justificatif obligatoire', () => {
  assert.deepEqual(JUSTIFY_REASONS, ['Maladie', 'Réunion de famille', 'Accident de transport', 'Déplacement avec la famille', 'Autre']);
  const ab = (id, date) => ({ id, date, student: 'X', kind: 'ABSENCE', slot: 'Journée', justified: false });
  const list = [ab('a', '2026-10-15'), ab('b', '2026-10-16'), ab('c', '2026-10-19'), ab('d', '2026-10-21'), { ...ab('e', '2026-10-20'), student: 'Y' }];
  assert.equal(absenceStreak(list, list[1]), 3); // jeudi, vendredi, lundi : le week-end ne coupe pas la suite
  assert.equal(absenceStreak(list, list[3]), 1); // mardi manquant : nouvelle suite
  const a = list[0];
  assert.match(familyRequestErrors(a, { reason: 'Maladie' }, '2026-10-15T18:00', { streak: 3 })[0], /justificatif/);
  assert.deepEqual(familyRequestErrors(a, { reason: 'Maladie', photo: 'data:x' }, '2026-10-15T18:00', { streak: 3 }), []);
  assert.deepEqual(familyRequestErrors(a, { reason: 'Maladie' }, '2026-10-15T18:00', { streak: 2 }), []);
});

// Reprise de l'export EduFinance (caisse) : tarifs, élèves rapprochés, mois payés, dépenses
import { readEduFinance, mapClass, expenseCategory, isEduFinance } from '../src/rules/eduFinanceImport.js';
test('EduFinance : tarifs, rapprochement des élèves, mois de scolarité, dépenses et versements', () => {
  const book = {
    annees_scolaires: [['id', 'libelle', 'courante'], ['3', '2025-2026', '0'], ['4', '2026-2027', '1']],
    classes: [['id', 'nom', 'tarif_inscription', 'tarif_ecolage', 'tarif_fascicule', 'tarif_location', 'tarif_reinscription'], ['1', '1e STMG', '800000', '585000', '120000', '20000', '750000'], ['3', 'Classe test', '1', '1', '1', '1', '1'], ['19', 'Tle 25', '0', '525000', '0', '0', '375000']],
    eleves: [['id', 'nom', 'prenom', 'classe_id', 'annee_id', 'fascicule_paye', 'location_payee'], ['10', 'RAKOTO', 'Benja', '1', '4', '1', '0'], ['11', 'RABE', 'Lova Tiana', '1', '4', '0', '0'], ['12', 'INCONNU', 'Personne', '1', '4', '0', '0'], ['13', 'ANCIEN', 'Élève', '1', '3', '0', '0']],
    entrees: [['id', 'annee_id', 'numero', 'date', 'type', 'eleve_nom', 'description', 'montant', 'eleve_id'], ['1', '4', '1ES-001', '05/09/2026', 'reinscription', 'RAKOTO Benja', 'Réinscription', '750000', '10'], ['2', '4', '1ES-002', '06/09/2026', 'ecolage', 'RABE Lova', 'Écolage Septembre', '585000', '11'], ['3', '3', 'X', '01/06/2026', 'inscription', 'ANCIEN Élève', '', '10', '13']],
    mois_ecolage: [['id', 'eleve_id', 'annee_id', 'mois_index'], ['1', '11', '4', '0'], ['2', '11', '4', '1'], ['3', '10', '4', '0']],
    sorties: [['id', 'annee_id', 'numero', 'date', 'motif', 'montant'], ['1', '4', 'SOR-1', '21/07/2026', 'Salaire gardien juillet', '300000'], ['2', '4', 'SOR-2', '22/07/2026', 'Versement en banque', '5000000'], ['3', '4', 'SOR-3', '23/07/2026', 'Facture JIRAMA', '640000']],
  };
  assert.equal(isEduFinance(book), true);
  const students = [{ lastName: 'RAKOTO', firstName: 'Benja' }, { lastName: 'RABE', firstName: 'Lova' }];
  const r = readEduFinance(book, students);
  assert.equal(r.year, '2026-2027');
  assert.deepEqual(r.fees, [{ cls: '1re STMG', inscription: 800000, reinscription: 750000, ecolage: 585000, fascicule: 120000, location: 20000 }]);
  assert.deepEqual(r.unmappedClasses, ['Tle 25']); // « Classe test » ignorée
  assert.deepEqual(r.matched, { exact: 1, proche: 1 });
  assert.deepEqual(r.unmatched.map((u) => u.name), ['INCONNU Personne']);
  assert.deepEqual(r.paid['RAKOTO BENJA'].sort(), ['ECO-09', 'FASCICULE', 'REINSCRIPTION']);
  assert.deepEqual(r.paid['RABE LOVA'].sort(), ['ECO-09', 'ECO-10']);
  assert.equal(r.movements.length, 2); // l'encaissement de l'année précédente n'est pas repris
  assert.equal(r.movements[1].journal, 'ECOLAGE');
  assert.deepEqual(r.expenses.map((x) => x.category), ['Salaires et avances', 'Électricité et eau']);
  assert.equal(r.transfers.length, 1);
  assert.equal(mapClass('2nde'), '2de');
  assert.equal(expenseCategory('Achat d\'un paquet de plastique'), 'Fournitures');
  assert.deepEqual(['Prélèvement Direction du 17/12/26', 'Virement d\'écolage Jan', 'Natation du 16/12/26 + Frais', 'Achat de 2 pack d\'eau vive', 'Achat de robinet', 'Paiement Jirama octobre'].map(expenseCategory),
    ['Prélèvements de la Direction', 'TRANSFERT', 'Activités des élèves', 'Fournitures', 'Entretien et réparations', 'Électricité et eau']);
});

test('reprise d\'un reçu papier : hors espèces du jour, classée selon son mode dans l\'export du mois', async () => {
  const { expectedCash } = await import('../src/rules/cashControl.js');
  const { methodOf } = await import('../src/rules/accounting.js');
  const m = { dir: 'IN', amount: 50000, method: 'Reprise reçu papier n° 0412 — Espèces' };
  assert.equal(expectedCash(10000, [m, { dir: 'IN', amount: 2000, method: 'Espèces' }]), 12000);
  assert.equal(methodOf(m), 'Espèces');
  assert.equal(methodOf({ method: 'Reprise reçu papier n° 7 — Chèque n° 3318820' }), 'Chèque');
});

test('inventaire : matériel perdu sorti du stock, retrouvé, signalé à faire', async () => {
  const { reportLost, foundLost, usable, inventoryAlerts } = await import('../src/rules/inventory.js');
  const chair = { id: 'c', name: 'Chaise élève', qty: 10, broken: 2 };
  assert.throws(() => reportLost(chair, 9, 'salle 12', 'Direction', '2026-11-10'), /Seulement 8/);
  assert.throws(() => reportLost(chair, 1, ' ', 'Direction', '2026-11-10'), /Indiquer où/);
  const lost = reportLost(chair, 2, 'salle 12', 'Direction', '2026-11-10');
  assert.equal(lost.qty, 8); assert.equal(lost.lost, 2); assert.equal(usable(lost), 6);
  assert.ok(inventoryAlerts([lost], '2026-11-10').some((a) => a.kind === 'PERDU'));
  const back = foundLost(lost, 1, 'Direction', '2026-11-11');
  assert.equal(back.qty, 9); assert.equal(back.lost, 1);
  assert.throws(() => foundLost(back, 2, 'Direction', '2026-11-11'), /incorrecte/);
});

test('modèle Excel : onglet 11 Dépenses (catégorie, mode, ligne illisible signalée)', async () => {
  const { bookToImport } = await import('../src/rules/templateImport.js');
  const r = bookToImport({ '11 Dépenses': [['Date', 'Libellé', 'Montant (Ar)', 'Catégorie', 'Mode', 'N° de pièce'],
    ['02/11/2026', 'Achat des chaises', '940 000', 'Entretien et réparations', 'Espèces', 'SOR-0154'],
    ['02/11/2026', 'Déplacement versement', 4000, '', 'Chèque', 'SOR-0157'],
    ['xx', 'Sans date', 100, '', '', '']] });
  assert.equal(r.expenses.length, 2);
  assert.deepEqual(r.expenses.map((x) => [x.id, x.category, x.method, x.amount, x.date]), [['tpl-SOR-0154', 'Entretien et réparations', 'ESPECES', 940000, '2026-11-02'], ['tpl-SOR-0157', 'Transport', 'CHEQUE', 4000, '2026-11-02']]);
  assert.equal(r.expenseErrors.length, 1);
});

test('identifiants : 2 lettres du nom + prénom, homonymes départagés, même responsable = même identifiant', async () => {
  const { loginFor, splitGuardianName } = await import('../src/rules/logins.js');
  const { schoolLogins, accountsFor } = await import('../src/rules/enrollment.js');
  assert.equal(loginFor('Fara', 'AMBOARA'), 'am.fara');
  assert.equal(loginFor('Lova Hery', 'MAROVAVY'), 'ma.lova');
  assert.equal(loginFor('Fara', 'AMBOARA', new Set(['am.fara'])), 'amb.fara');
  assert.equal(loginFor('Lalao', 'RA', new Set(['ra.lalao'])), 'ra.lalao2');
  assert.deepEqual(splitGuardianName({ name: 'Mme RAKOTO Voahangy' }), { last: 'RAKOTO', first: 'Voahangy' });
  const mum = { name: 'Mme AMBOARA Hanta', relation: 'Mère', phone: '034 11 111 11' };
  const kids = [{ id: 'a', firstName: 'Fara', lastName: 'AMBOARA', guardians: [mum] }, { id: 'b', firstName: 'Sitraka Félicie', lastName: 'AMBOARA', guardians: [mum] },
    { id: 'c', firstName: 'Fara', lastName: 'AMBOARA', guardians: [] }];
  const logins = schoolLogins(kids);
  const ids = kids.map((k) => accountsFor(k, logins)[0].login);
  assert.equal(new Set(ids).size, 3); // homonymes « am.fara » départagés
  assert.equal(accountsFor(kids[0], logins)[1].login, accountsFor(kids[1], logins)[1].login); // même mère, même identifiant
});

test('EduFinance : le trajet pour un versement est une dépense, le versement un transfert', async () => {
  const { expenseCategory } = await import('../src/rules/eduFinanceImport.js');
  assert.equal(expenseCategory('Déplacement versement vers à banque'), 'Transport');
  assert.equal(expenseCategory('Versement espèces n°887399'), 'TRANSFERT');
});

test('ordre des matières de l\'école (bulletins, conseil)', async () => {
  const { sortSubjects } = await import('../src/rules/subjectOrder.js');
  const l = ['EPS', 'Vie de classe', 'Droit', 'Spécialité SVT', 'Philosophie', 'Français', 'Mandarin', 'Anglais', 'MSGN', 'Économie', 'Physique-Chimie'].map((label) => ({ label, id: label }));
  assert.deepEqual(sortSubjects(l).map((s) => s.label), ['Français', 'Philosophie', 'Anglais', 'Mandarin', 'Physique-Chimie', 'Spécialité SVT', 'Droit', 'Économie', 'MSGN', 'EPS', 'Vie de classe']);
});

test('création groupée des professeurs : nom, prénom d\'usage, rapprochement avec l\'emploi du temps', async () => {
  const { splitName, matchTeacher } = await import('../src/rules/teacherMatch.js');
  assert.deepEqual(splitName('DUPONT Valentin Tilleul'), { last: 'DUPONT', first: 'Valentin Tilleul' });
  const list = [{ name: 'M. Tilleul', subjects: ['SGN'], classes: ['1re STMG'] }, { name: 'M. Frêne', subjects: ['Mathématiques'], classes: ['Terminale STMG'] }];
  const a = matchTeacher('DUPONT Valentin Tilleul', list);
  assert.equal(a.teacher, 'M. Tilleul'); assert.equal(a.usual, 'Tilleul'); assert.equal(a.civility, 'Monsieur');
  const b = matchTeacher('FRÊNE Basile', list);
  assert.equal(b.teacher, 'M. Frêne'); assert.equal(b.usual, 'Basile');
});

test('reprise des absences du 1er trimestre : ajoutée aux absences saisies dans l\'ENT', async () => {
  const { absenceTotals } = await import('../src/rules/absenceCarry.js');
  const carry = { until: '2026-11-10', students: { 'TEST Élève': { justified: 4, unjustified: '', late: 2 } } };
  assert.deepEqual(absenceTotals('TEST Élève', { justified: 1, unjustified: 2, late: 0 }, carry), { justified: 5, unjustified: 2, late: 2 });
  assert.deepEqual(absenceTotals('AUTRE Élève', {}, carry), { justified: 0, unjustified: 0, late: 0 });
});

test('appel fermé 15 minutes après le début du cours', async () => {
  const { callOpen } = await import('../src/rules/attendance.js');
  const s = { date: '2026-12-01', start: '08:00', end: '10:00' };
  assert.equal(callOpen(s, { date: '2026-12-01', time: '07:52' }), true);
  assert.equal(callOpen(s, { date: '2026-12-01', time: '08:15' }), true);
  assert.equal(callOpen(s, { date: '2026-12-01', time: '08:16' }), false);
  assert.equal(callOpen(s, { date: '2026-12-02', time: '08:05' }), false);
});

test('rémunération : horaire, fixe, prorata (date d\'entrée ou semaines)', async () => {
  const { monthPay } = await import('../src/rules/pay.js');
  assert.equal(monthPay({ payMode: 'HORAIRE', rate: 40000 }, '2026-11', { hours: 9 }), 360000);
  assert.equal(monthPay({ payMode: 'FIXE', monthly: 600000 }, '2026-11'), 600000);
  assert.equal(monthPay({ payMode: 'PRORATA', monthly: 600000, entry: '2026-11-16' }, '2026-11'), 300000); // 15 jours sur 30
  assert.equal(monthPay({ payMode: 'PRORATA', monthly: 600000, entry: '2026-12-01' }, '2026-11'), 0);
  assert.equal(monthPay({ payMode: 'PRORATA', prorataBase: 'SEMAINES', monthly: 600000 }, '2026-11', { weeks: 3, weeksInMonth: 4 }), 450000);
});

test('création groupée : diminutif (Lavandette → Lavande) et nom de l\'emploi du temps entre parenthèses', async () => {
  const { matchTeacher } = await import('../src/rules/teacherMatch.js');
  const list = [{ name: 'Mme Lavande', subjects: ['Mandarin'], classes: ['6e'] }];
  assert.equal(matchTeacher('RABE Lavandette Jo', list).usual, 'Lavande');
  const r = matchTeacher('RABE Jo Lala (Mme Lavande)', list);
  assert.equal(r.teacher, 'Mme Lavande'); assert.equal(r.usual, 'Lavande'); assert.equal(r.first, 'Jo Lala');
});

test('accueil : aujourd\'hui (comparé au jour de classe précédent) et semaine du lundi au vendredi', () => {
  assert.deepEqual(periodRange('2026-10-13', 'DAY'), { from: '2026-10-13', to: '2026-10-13', prevFrom: '2026-10-12', prevTo: '2026-10-12' });
  assert.equal(periodRange('2026-10-12', 'DAY').prevFrom, '2026-10-09'); // lundi → vendredi
  assert.deepEqual(periodRange('2026-10-14', 'WEEK'), { from: '2026-10-12', to: '2026-10-16', prevFrom: '2026-10-05', prevTo: '2026-10-09' });
  assert.equal(periodRange('2026-10-18', 'WEEK').from, '2026-10-12'); // dimanche : semaine écoulée
});

test('départ de la CPE : le secrétariat reçoit ses alertes à partir de la date choisie', async () => {
  const { coveringFor, cpeHandedOver } = await import('../src/delegationStore.js');
  const h = { since: '2027-01-04' };
  assert.equal(cpeHandedOver('2027-01-03', h), false);
  assert.equal(cpeHandedOver('2027-01-04', h), true);
  assert.deepEqual(coveringFor('BUREAU', '2027-01-05', {}, h), ['VIE_SCOLAIRE']);
  assert.deepEqual(coveringFor('BUREAU', '2026-12-10', {}, h), []);
  assert.deepEqual(coveringFor('VIE_SCOLAIRE', '2027-01-05', {}, h), []);
});

test('carnets en ligne : classes envoyées, services du professeur, spécialités, résumé', async () => {
  const { buildRoster, servicesFor, specialtyOf } = await import('../src/online/roster.js');
  const students = [
    { cls: '1re Générale', lastName: 'ALPHA', firstName: 'Ana', specialties: ['MATHS'], birthDate: '2010-01-01', phones: ['034'] },
    { cls: '1re Générale', lastName: 'BETA', firstName: 'Bo', specialties: ['SVT'] },
    { cls: '1re Générale', lastName: 'DELTA', firstName: 'Di', specialties: [] },
    { cls: '2de', lastName: 'GAMMA', firstName: 'Gil' },
  ];
  const fiches = { t1: { services: [{ subject: 'Spécialité Mathématiques', classes: ['1re Générale'] }, { subject: 'Mathématiques', classes: ['2de', '6e'] }] } };
  const r = buildRoster({ students, fiches, teachers: [{ id: 't1', name: 'M. Un' }, { id: 't2', name: 'Mme Deux' }] });
  assert.deepEqual(Object.keys(r.students[0]).sort(), ['cls', 'firstName', 'lastName', 'specialties', 'usualName']); // rien d'autre ne part (prénom d'usage : noms courts)
  assert.ok(r.warnings.some((w) => w.includes('Mme Deux')) && r.warnings.some((w) => w.includes('« 6e »')));
  const s = servicesFor(r, 't1');
  assert.deepEqual(s.map((x) => x.id), ['1re Générale|Spécialité Mathématiques', '2de|Mathématiques', '6e|Mathématiques']);
  assert.deepEqual(s[0].students, ['ALPHA Ana', 'DELTA Di']); // BETA n'a pas la spécialité ; DELTA sans choix connu reste
  assert.deepEqual(servicesFor(r, 't2'), []);
  assert.equal(specialtyOf('Spécialité Physique-Chimie', 'Terminale Générale'), 'PC');
  assert.equal(specialtyOf('Mathématiques', '1re Générale'), null);
  const { serviceSummary } = await import('../src/components/NotesReceived.jsx').catch(() => ({}));
  if (serviceSummary) {
    const x = serviceSummary({ evaluations: { [s[0].id]: [{ id: 'e1' }, { id: 'e2' }] }, grades: { [s[0].id]: { 'ALPHA Ana': { e1: '12', e2: '' } } }, myComps: { [s[0].id]: ['C'] } }, s[0]);
    assert.deepEqual([x.got, x.expected, x.competencies], [1, 4, 1]);
  }
});

test('import : classes et matières des enseignements, toutes écritures', async () => {
  const { splitClasses } = await import('../src/rules/importer.js');
  const { checkAgainstAssignments } = await import('../src/rules/timetableImport.js');
  assert.deepEqual(splitClasses('5ème et 4ème'), ['5e', '4e']);
  assert.deepEqual(splitClasses('4e-5e ; 3e'), ['4e', '5e', '3e']);
  assert.deepEqual(splitClasses('2nde - 1e STMG - Tle STMG'), ['2de', '1re STMG', 'Terminale STMG']);
  assert.deepEqual(checkAgainstAssignments([{ teacherId: 'M. X', subject: 'Physique-Chimie', cls: '5e', line: 2 }], [{ name: 'M. X', subjects: ['PC'], classes: ['5e'] }]), []);
  assert.equal(checkAgainstAssignments([{ teacherId: 'M. X', subject: 'Physique-Chimie', cls: '6e', line: 2 }], [{ name: 'M. X', subjects: ['PC'], classes: ['5e'] }]).length, 1);
});

test('cours ajouté : exceptionnel (motif, jusqu\'au) ou définitif (chaque semaine)', async () => {
  const { changeErrors, changeNotice, applyChanges } = await import('../src/rules/timetableChanges.js');
  const base = { type: 'AJOUT', cls: '1re STMG', subject: 'Management', date: '2026-11-16', start: '14:00', end: '15:00' };
  assert.ok(changeErrors({ ...base, addMode: 'PONCTUEL' }).some((e) => e.includes('motif')));
  assert.equal(changeErrors({ ...base, addMode: 'DEFINITIF' }).length, 0);
  const lbl = (d) => d;
  assert.match(changeNotice({ ...base, addMode: 'PONCTUEL', reason: 'Soutien', until: '2026-11-30' }, lbl).text, /chaque lundi, du 2026-11-16 au 2026-11-30/);
  const sessions = [{ date: '2026-12-14', start: '08:00', end: '09:00', cls: '1re STMG', subject: 'Anglais' }];
  assert.equal(applyChanges(sessions, [{ ...base, id: 'a', addMode: 'PONCTUEL', reason: 'Soutien', until: '2026-11-30' }]).length, 1 + 3);
  const def = applyChanges(sessions, [{ ...base, id: 'b', addMode: 'DEFINITIF' }]).filter((s) => s.subject === 'Management');
  assert.equal(def.length, 5); assert.equal(def[0].status, undefined); // 16/11 → 14/12
  assert.equal(applyChanges(sessions, [{ ...base, id: 'c', reason: 'Rattrapage' }]).length, 2); // ancien format : une date
});

test('STMG : Management et SGN distincts en 1re, MSGN unique en Terminale, Mercatique', async () => {
  const { normalizeSubjects } = await import('../src/rules/importer.js');
  const { checkAgainstAssignments: c } = await import('../src/rules/timetableImport.js');
  assert.deepEqual(normalizeSubjects('Management, sciences de gestion et numérique, Spé Mercatique'), ['Management, sciences de gestion et numérique', 'Mercatique']);
  const A = [{ name: 'M. F', subjects: normalizeSubjects('SGN, MSGN'), classes: ['1re STMG', 'Terminale STMG'] }];
  assert.deepEqual(c([{ teacherId: 'M. F', subject: 'Sciences de gestion et numérique', cls: '1re STMG', line: 1 }, { teacherId: 'M. F', subject: 'Management, sciences de gestion et numérique', cls: 'Terminale STMG', line: 2 }], A), []);
  assert.equal(c([{ teacherId: 'M. F', subject: 'Management', cls: '1re STMG', line: 3 }], A).length, 1); // autre professeur
  assert.deepEqual(c([{ teacherId: 'Mme S', subject: 'Parcours d\'ouverture', cls: '2de', line: 4 }], A), []);
});

test('bulletin : ordre de l\'école, matière à deux professeurs, minimum de notes', async () => {
  const { orderSubjects, combineTeachers } = await import('../src/rules/bulletin.js');
  const { minEvaluationsFor } = await import('../src/rules/grading.js');
  assert.deepEqual(orderSubjects(['EPS', 'Mathématiques', 'Français', 'Anglais'].map((label) => ({ label }))).map((r) => r.label), ['Français', 'Anglais', 'Mathématiques', 'EPS']);
  const c = combineTeachers([{ teacher: 'M. A', average: 12, appreciation: 'Bien.', competencies: ['X'] }, { teacher: 'Mme B', average: 15, appreciation: 'Sérieux.', competencies: ['X', 'Y'] }]);
  assert.equal(c.average, 13.5); assert.deepEqual(c.competencies, ['X', 'Y']); assert.equal(c.appreciation, 'M. A : Bien.\nMme B : Sérieux.');
  assert.equal(combineTeachers([{ teacher: 'M. A', average: 12 }, { teacher: 'Mme B', average: null }]).average, 12);
  assert.equal(minEvaluationsFor({ subject: 'EMC' }, 4), 2);
  assert.equal(minEvaluationsFor({ subject: 'Enseignement moral et civique' }, 4), 2);
  assert.equal(minEvaluationsFor({ subject: 'Espagnol', shared: true }, 4), 2);
  assert.equal(minEvaluationsFor({ subject: 'Mathématiques' }, 4), 4);
});

test('matière partagée : seul l\'Enseignement scientifique (50/50, 2 notes chacun)', async () => {
  const { servicesFor, isShareable } = await import('../src/online/roster.js');
  const { minEvaluationsFor } = await import('../src/rules/grading.js');
  assert.ok(isShareable('Enseignement scientifique')); assert.ok(!isShareable('Management, sciences de gestion et numérique'));
  const roster = { names: { f: 'M. F', k: 'Mme K', a: 'M. A', b: 'Mme B' }, students: [], services: {
    f: [{ subject: 'MSGN', classes: ['Terminale STMG'] }], k: [{ subject: 'MSGN', classes: ['Terminale STMG'] }],
    a: [{ subject: 'Enseignement scientifique', classes: ['1re Générale'] }], b: [{ subject: 'Enseignement scientifique', classes: ['1re Générale'] }] } };
  const msgn = servicesFor(roster, 'f')[0]; const es = servicesFor(roster, 'a')[0];
  assert.deepEqual(msgn.coTeachers, ['Mme K']); assert.equal(msgn.common, true); assert.equal(minEvaluationsFor(msgn, 4), 4);
  assert.ok(es.shared); assert.equal(minEvaluationsFor(es, 4), 2);
});

test('bonus / malus sur un devoir (pas sur la moyenne)', async () => {
  const { studentAverage, bonusErrors } = await import('../src/rules/grading.js');
  const evs = [{ id: 'a', scale: 20, coef: 1 }, { id: 'b', scale: 20, coef: 1 }];
  assert.equal(studentAverage(evs, { a: '10', b: '14' }), 12);
  assert.equal(studentAverage(evs, { a: '10', b: '14' }, { a: { points: 2, reason: 'Présentation' } }), 13);
  assert.equal(studentAverage(evs, { a: '19.5', b: '14' }, { a: { points: 2, reason: 'x' } }), 17); // plafonné au barème
  assert.equal(studentAverage(evs, { a: 'ABS', b: '14' }, { a: { points: 2, reason: 'x' } }), 14); // absent : pas de bonus
  assert.deepEqual(bonusErrors({ a: { points: 1 } }), ['motif à indiquer']);
  assert.deepEqual(bonusErrors({ a: { points: 3, reason: 'x' } }, 2), ['au plus ± 2 points']);
});

test('absents aux devoirs : les ABS des carnets', async () => {
  const { absencesAtTests } = await import('../src/components/AbsentAtTests.jsx').catch(() => ({}));
  if (!absencesAtTests) return;
  const carnets = [{ owner: 't1', value: { evaluations: { '6e|Arts plastiques': [{ id: 'e1', title: 'Croquis', date: '2026-11-10' }, { id: 'e2', title: 'Couleurs', date: '2026-11-12' }] },
    grades: { '6e|Arts plastiques': { 'ALPHA Ana': { e1: 'abs', e2: '12' }, 'BETA Bo': { e2: ' ABS ' } } } } }];
  const r = absencesAtTests(carnets, { t1: 'Mme F' });
  assert.deepEqual(r.map((x) => [x.date, x.student, x.title, x.teacher, x.cls]), [['2026-11-12', 'BETA Bo', 'Couleurs', 'Mme F', '6e'], ['2026-11-10', 'ALPHA Ana', 'Croquis', 'Mme F', '6e']]);
});

test('calendrier Parcoursup 2027 : dates des deux Terminales', async () => {
  const { PARCOURSUP_2027 } = await import('../src/data/events.js');
  assert.equal(PARCOURSUP_2027.length, 6);
  assert.ok(PARCOURSUP_2027.every((e) => e.classes.includes('Terminale STMG') && e.classes.includes('Terminale Générale') && /Parcoursup/.test(e.title)));
  assert.deepEqual(PARCOURSUP_2027.find((e) => e.id === 'ps27-2').end, '2027-03-11');
});

test('bulletins en ligne : matières de la classe, spécialités, ES à deux professeurs, moyennes', async () => {
  const { buildClassBulletins } = await import('../src/rules/onlineBulletins.js');
  const students = [{ cls: 'Terminale Générale', lastName: 'ALPHA', firstName: 'Ana', specialties: ['MATHS'], birthDate: '2008-03-01', sex: 'F' },
    { cls: 'Terminale Générale', lastName: 'BETA', firstName: 'Bo', specialties: ['SVT'], sex: 'M' }, { cls: '6e', lastName: 'GAMMA', firstName: 'Gil' }];
  const roster = { names: { m: 'M. Maths', a: 'Mme ES1', b: 'M. ES2' }, students: students.map(({ cls, lastName, firstName, specialties }) => ({ cls, lastName, firstName, specialties: specialties ?? [] })),
    services: { m: [{ subject: 'Spécialité Mathématiques', classes: ['Terminale Générale'] }], a: [{ subject: 'Enseignement scientifique', classes: ['Terminale Générale'] }], b: [{ subject: 'Enseignement scientifique', classes: ['Terminale Générale'] }] } };
  const ev = (k) => ({ evaluations: { [k]: [{ id: 'e', scale: 20, coef: 1 }] } });
  const carnets = {
    m: { ...ev('Terminale Générale|Spécialité Mathématiques'), grades: { 'Terminale Générale|Spécialité Mathématiques': { 'ALPHA Ana': { e: '16' } } }, myComps: { 'Terminale Générale|Spécialité Mathématiques': ['Raisonner'] }, comments: { 'Terminale Générale|Spécialité Mathématiques:ALPHA Ana': { text: 'Très bien.', validated: true } } },
    a: { ...ev('Terminale Générale|Enseignement scientifique'), grades: { 'Terminale Générale|Enseignement scientifique': { 'ALPHA Ana': { e: '10' }, 'BETA Bo': { e: '12' } } } },
    b: { ...ev('Terminale Générale|Enseignement scientifique'), grades: { 'Terminale Générale|Enseignement scientifique': { 'ALPHA Ana': { e: '14' }, 'BETA Bo': { e: '16' } } } },
  };
  const out = buildClassBulletins({ cls: 'Terminale Générale', students, roster, carnets });
  assert.equal(out.length, 2);
  const ana = out.find((b) => b.student === 'ALPHA Ana'); const bo = out.find((b) => b.student === 'BETA Bo');
  assert.deepEqual(ana.rows.map((r) => r.label).sort(), ['Enseignement scientifique', 'Spécialité Mathématiques']);
  assert.deepEqual(bo.rows.map((r) => r.label), ['Enseignement scientifique']); // pas la spécialité maths
  const es = ana.rows.find((r) => r.label === 'Enseignement scientifique');
  assert.equal(es.avg, 12); assert.equal(es.teacher, 'ES1 / ES2'); // prénom seulement assert.equal(es.classAvg, 13);
  assert.equal(ana.rows.find((r) => r.label === 'Spécialité Mathématiques').appreciation, 'Très bien.');
  assert.equal(ana.general, 14); assert.match(ana.birthLine, /Née le/);
});

test('identifiant : prénom d\'usage composé en entier', async () => {
  const { loginFor } = await import('../src/rules/logins.js');
  assert.equal(loginFor('Ny Fitia Hasina', 'RAZAFITEST', new Set(), 'Ny Fitia'), 'ra.nyfitia');
  assert.equal(loginFor('Ana\'s Fanja', 'RAKOTOMALALA', new Set(), 'Ana\'s'), 'ra.anas');
  assert.equal(loginFor('Jean Tsiry', 'RAKOTO'), 'ra.jean');
});

test('identifiants d\'aperçu : prénom d\'usage, comme le compte créé', async () => {
  const { schoolLogins, accountsFor } = await import('../src/rules/enrollment.js');
  const p = { id: 'x', lastName: 'RAZAFITEST', firstName: 'Ny Fitia Hasina', usualName: 'Ny Fitia', guardians: [] };
  const q = { id: 'y', lastName: 'TSIMBA', firstName: 'Fanilo Dylan', usualName: 'Dylan', guardians: [] };
  const m = schoolLogins([p, q]);
  assert.equal(accountsFor(p, m)[0].login, 'ra.nyfitia');
  assert.equal(accountsFor(q, m)[0].login, 'ts.dylan');
});

test('nom court d\'un élève : initiale du nom + prénom d\'usage', async () => {
  const { shortName, setCurrentRoster } = await import('../src/online/roster.js');
  setCurrentRoster({ students: [{ lastName: 'RAVO ANDRIAMBELO', firstName: 'Lalaina Anay', usualName: 'Lalaina' }, { lastName: 'TSIMBA', firstName: 'Fanilo Dylan', usualName: '' }] });
  assert.equal(shortName('RAVO ANDRIAMBELO Lalaina Anay'), 'R. Lalaina');
  assert.equal(shortName('TSIMBA Fanilo Dylan'), 'T. Fanilo');
  assert.equal(shortName('RAKOTO Aina'), 'R. Aina'); // hors liste : lecture du nom
  setCurrentRoster(null);
});

test('dates clés Parcoursup : rappel avant et pendant la période', async () => {
  const { keyDateAlerts } = await import('../src/rules/keyDates.js');
  const ev = [{ id: 'a', title: 'Parcoursup : ouverture', date: '2026-12-17', classes: ['Terminale STMG'] },
    { id: 'b', title: 'Parcoursup : saisie des vœux', date: '2027-01-18', end: '2027-03-11', classes: ['Terminale STMG'] }, { id: 'c', title: 'Conseil', date: '2026-12-15' }];
  assert.deepEqual(keyDateAlerts(ev, '2026-12-14').map((k) => k.id), ['a']);
  assert.match(keyDateAlerts(ev, '2026-12-14')[0].text, /dans 3 jours/);
  assert.deepEqual(keyDateAlerts(ev, '2027-02-01', { cls: 'Terminale STMG' }).map((k) => k.ongoing), [true]);
  assert.deepEqual(keyDateAlerts(ev, '2027-02-01', { cls: '6e' }), []);
  assert.deepEqual(keyDateAlerts(ev, '2026-11-13'), []);
});

test('EPS : 3 notes minimum ; message de l\'administration avant l\'arrêt des notes', async () => {
  const { minEvaluationsFor, isEps } = await import('../src/rules/grading.js');
  const { minimumNoticeDue } = await import('../src/data/minimumNotice.js');
  assert.equal(minEvaluationsFor({ subject: 'EPS' }, 4), 3);
  assert.equal(minEvaluationsFor({ subject: 'Éducation physique et sportive' }, 4), 3);
  assert.ok(isEps({ subject: 'EPS' })); assert.ok(!isEps({ subject: 'Espagnol' }));
  const base = { min: 4, validated: false, stop: '2026-11-27' };
  assert.equal(minimumNoticeDue({ ...base, count: 2, date: '2026-11-16' }), true);
  assert.equal(minimumNoticeDue({ ...base, count: 4, date: '2026-11-16' }), false);
  assert.equal(minimumNoticeDue({ ...base, count: 2, date: '2026-11-01' }), false); // trop tôt
  assert.equal(minimumNoticeDue({ ...base, count: 2, date: '2026-11-16', validated: true }), false);
  assert.equal(minimumNoticeDue({ ...base, min: 2, count: 1, date: '2026-11-16' }), false); // EMC / ES : pas ce message
  assert.equal(minimumNoticeDue({ ...base, min: 3, count: 2, date: '2026-11-20' }), true); // EPS
});

test('Conseil en ligne : grille à partir des carnets, ES 50/50, avis, saisies', async () => {
  const { buildCouncil, councilKey, rosterClasses } = await import('../src/rules/onlineCouncil.js');
  const roster = {
    students: [{ cls: 'Terminale STMG', lastName: 'RABE', firstName: 'Aina' }, { cls: 'Terminale STMG', lastName: 'ZAFY', firstName: 'Lova' }, { cls: '6e', lastName: 'X', firstName: 'Y' }],
    services: { t1: [{ subject: 'Mathématiques', classes: ['Terminale STMG'] }], t2: [{ subject: 'Enseignement scientifique', classes: ['Terminale STMG'] }], t3: [{ subject: 'Enseignement scientifique', classes: ['Terminale STMG'] }], t4: [{ subject: 'EPS', classes: ['Terminale STMG'] }] },
    names: { t1: 'M. A', t2: 'Mme B', t3: 'M. C', t4: 'M. D' },
  };
  const ev = (id) => [{ id, scale: 20, coef: 1, normalize: true }];
  const carnets = {
    t1: { evaluations: { 'Terminale STMG|Mathématiques': ev('e1') }, grades: { 'Terminale STMG|Mathématiques': { 'RABE Aina': { e1: '12' }, 'ZAFY Lova': { e1: '8' } } }, validated: { 'Terminale STMG|Mathématiques': true },
      flags: { 'Terminale STMG|Mathématiques:ZAFY Lova': { ids: ['BAVARD'], note: '' } } },
    t2: { evaluations: { 'Terminale STMG|Enseignement scientifique': ev('e2') }, grades: { 'Terminale STMG|Enseignement scientifique': { 'RABE Aina': { e2: '10' } } } },
    t3: { evaluations: { 'Terminale STMG|Enseignement scientifique': ev('e3') }, grades: { 'Terminale STMG|Enseignement scientifique': { 'RABE Aina': { e3: '14' } } } },
  };
  const c = buildCouncil({ cls: 'Terminale STMG', roster, carnets });
  assert.deepEqual(c.students, ['RABE Aina', 'ZAFY Lova']);
  const aina = c.rows.find((r) => r.name === 'RABE Aina');
  assert.equal(aina.avgs['Enseignement scientifique'], 12); // 50/50
  assert.equal(aina.avgs['Mathématiques'], 12);
  assert.equal(aina.general, 12);
  assert.deepEqual(c.rows.find((r) => r.name === 'ZAFY Lova').flags.map((f) => f.flag), ['BAVARD']);
  const eps = c.entries.find((e) => e.subject === 'EPS');
  assert.equal(eps.min, 3); assert.equal(eps.opened, false);
  assert.equal(c.entries.find((e) => e.subject === 'Mathématiques').validated, true);
  assert.equal(c.entries.filter((e) => e.subject === 'Enseignement scientifique').length, 2);
  assert.equal(councilKey('Terminale STMG', 'RABE Aina'), 'conseil:Terminale STMG|RABE Aina');
  assert.deepEqual(rosterClasses(roster), ['6e', 'Terminale STMG']);
});

test('Sauvegarde complète : restauration, sans la session ni les envois en attente', async () => {
  const { readLocalData, restoreLocalData } = await import('../src/rules/backup.js');
  const mem = () => { const m = new Map(); return { get length() { return m.size; }, key: (i) => [...m.keys()][i], getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const a = mem(); a.setItem('ent-import-v1', JSON.stringify({ students: [1] })); a.setItem('ent-auth', '"x"'); a.setItem('ent-pending-carnet:1', '{}');
  const saved = Object.fromEntries(readLocalData(a));
  assert.deepEqual(Object.keys(saved), ['ent-import-v1']);
  const b = mem(); b.setItem('ent-s-old', '1'); b.setItem('ent-auth', '"session"');
  assert.equal(restoreLocalData(saved, b), 1);
  assert.equal(b.getItem('ent-s-old'), null); assert.equal(b.getItem('ent-auth'), '"session"');
  assert.deepEqual(JSON.parse(b.getItem('ent-import-v1')), { students: [1] });
  assert.throws(() => restoreLocalData({ foo: 1 }, b));
});

test('Caisse : correction par ligne inverse (Direction, motif) ; duplicata sur autorisation', async () => {
  const c = await import('../src/rules/cashControl.js');
  const m = { id: 'c1', dir: 'IN', journal: 'ECOLAGE', label: 'Écolage', method: 'Espèces', amount: 370000 };
  assert.ok(c.reverseMovement(m, [m], { by: 'S', role: 'BUREAU', reason: 'erreur de montant saisi', date: 'd', time: 't' }).error);
  assert.ok(c.reverseMovement(m, [m], { by: 'D', role: 'DIRECTION', reason: 'court', date: 'd', time: 't' }).error);
  const r = c.reverseMovement(m, [m], { by: 'D', role: 'DIRECTION', reason: 'erreur de montant saisi', date: 'd', time: 't' });
  assert.equal(r.movement.dir, 'OUT'); assert.equal(r.movement.amount, 370000); assert.equal(r.movement.reverses, 'c1');
  assert.ok(c.reverseMovement(m, [m, r.movement], { by: 'D', role: 'DIRECTION', reason: 'erreur de montant saisi', date: 'd', time: 't' }).error); // déjà corrigée
  assert.ok(c.reverseMovement(r.movement, [m, r.movement], { by: 'D', role: 'DIRECTION', reason: 'erreur de montant saisi', date: 'd', time: 't' }).error);
  const rec = { number: 'R1', status: 'VALIDE' };
  assert.equal(c.canPrintDuplicate(rec, 'BUREAU'), false); assert.equal(c.canPrintDuplicate(rec, 'DIRECTION'), true);
  const asked = c.requestDuplicate(rec, { by: 'S', reason: 'reçu perdu', at: 'x' }).receipt;
  assert.ok(c.decideDuplicate(asked, { by: 'S', role: 'BUREAU', approve: true, at: 'x' }).error);
  const ok = c.decideDuplicate(asked, { by: 'D', role: 'DIRECTION', approve: true, at: 'x' }).receipt;
  assert.equal(c.canPrintDuplicate(ok, 'BUREAU'), true);
  assert.equal(c.canPrintDuplicate(c.afterDuplicatePrint(ok, 'BUREAU'), 'BUREAU'), false); // une seule fois
});

test('Partage en ligne : groupes et fusion sans écrasement', async () => {
  globalThis.window ??= {}; // client.js lu hors navigateur
  const { merge3, groupOf } = await import('../src/online/shared.js');
  assert.equal(groupOf('ent-s-recus'), 'gestion'); assert.equal(groupOf('ent-s-comptes-tamatave'), 'gestion');
  assert.equal(groupOf('ent-s-sanctions'), 'classe'); assert.equal(groupOf('ent-import-v1'), 'equipe'); assert.equal(groupOf('ent-vie-ecole-v2'), 'ecole'); assert.equal(groupOf('ent-passages-v1'), 'equipe'); // soins : jamais chez les professeurs
  assert.equal(groupOf('ent-auth'), null); assert.equal(groupOf('ent-k-moi'), null); assert.equal(groupOf('ent-pending-carnet:1'), null);
  // deux postes ajoutent chacun un reçu : les deux sont gardés
  const base = [{ number: 'R1', total: 1 }];
  const here = [...base, { number: 'R2', total: 2 }];
  const there = [...base, { number: 'R3', total: 3 }];
  assert.deepEqual(merge3(base, here, there).map((r) => r.number).sort(), ['R1', 'R2', 'R3']);
  // statut changé ailleurs, rien ici : on prend celui d'ailleurs
  assert.equal(merge3(base, base, [{ number: 'R1', total: 1, status: 'ANNULE' }])[0].status, 'ANNULE');
  // supprimé ici, inchangé ailleurs : supprimé ; supprimé ici mais modifié ailleurs : gardé
  assert.deepEqual(merge3(base, [], base), []);
  assert.equal(merge3(base, [], [{ number: 'R1', total: 9 }]).length, 1);
  // premier démarrage (pas de base) : union
  assert.equal(merge3(undefined, [{ id: 'a' }], [{ id: 'b' }]).length, 2);
  // objets : chaque clé fusionnée
  assert.deepEqual(merge3({ a: 1, b: 1 }, { a: 2, b: 1 }, { a: 1, b: 3 }), { a: 2, b: 3 });
  assert.deepEqual(merge3(undefined, { a: 1 }, undefined), { a: 1 });
});

test('Tarifs réels 2026-2027 : mise à jour sans perdre les droits d\'examen ; articles', async () => {
  const { realFeesUpdate, realArticlesUpdate } = await import('../src/data/accounting.js');
  const up = realFeesUpdate([{ cls: '3e', plan: 0, inscription: 1, reinscription: 1, ecolage: 1, fascicule: 1, location: 5, examen: 2_440_000 }]);
  const e3 = up.find((r) => r.cls === '3e');
  assert.equal(e3.ecolage, 370_000); assert.equal(e3.inscription, 600_000); assert.equal(e3.examen, 2_440_000);
  assert.equal(up.find((r) => r.cls === 'Terminale STMG').ecolage, 700_000);
  const arts = realArticlesUpdate([{ id: 'a5', label: 'Séance de natation', price: 15_000 }, { id: 'a7', label: 'Tee-shirt scolaire', price: 35_000 }]);
  assert.equal(arts.find((a) => a.id === 'a5').price, 10_000); assert.equal(arts.find((a) => a.id === 'a7').price, 20_000);
  assert.ok(arts.some((a) => a.id === 'r-test' && a.price === 125_000)); assert.ok(arts.some((a) => a.id === 'r-dossier' && a.price === 100_000));
});

test('Manuels : remise annulée (erreur de clic) et perte annulée', async () => {
  const { lend, giveBack, cancelLend, cancelLoss } = await import('../src/rules/manuals.js');
  const m = { id: 'm1', title: 'Maths', returnable: true, stock: { BON: 2 } };
  const r = lend(m, [], { student: 'A', cls: '6e', state: 'BON', on: '2026-11-16', dueBack: '2027-06-30' });
  assert.equal(r.manual.stock.BON, 1);
  const c = cancelLend(r.manual, [r.loan], r.loan);
  assert.equal(c.manual.stock.BON, 2); assert.equal(c.loans.length, 0);
  const lost = giveBack(r.manual, r.loan, { state: 'PERDU', on: '2026-11-16' }).loan;
  assert.equal(lost.charge, 'A_REGLER');
  const back = cancelLoss(lost);
  assert.equal(back.stateIn, undefined); assert.equal(back.charge, undefined); assert.equal(back.returnedOn, undefined);
});

test('Relance de frais de scolarité : montant, mois, avertissement', async () => {
  const { relanceText } = await import('../src/rules/finance.js');
  const c = { student: 'RABE Aina', cls: '6e', overdue: 740_000, months: ['Octobre 2026', 'Novembre 2026'] };
  const t = relanceText(c, 'RELANCE');
  assert.match(t, /740 000 Ar/); assert.match(t, /Octobre 2026, Novembre 2026/); assert.doesNotMatch(t, /suspendre/);
  assert.match(relanceText(c, 'AVERTISSEMENT'), /suspendre/);
});


test('Bulletin en ligne : élève en nom complet, professeur en prénom seulement', async () => {
  const { buildClassBulletins, teacherFirst } = await import('../src/rules/onlineBulletins.js');
  const roster = { students: [{ cls: '6e', lastName: 'TSIMBA', firstName: 'Fanilo Dylan' }], services: { t1: [{ subject: 'Espagnol', classes: ['6e'] }] }, names: { t1: 'Rose Jacinthe EXEMPLE' }, firsts: { t1: 'Jacinthe' } };
  const b = buildClassBulletins({ cls: '6e', students: [{ cls: '6e', lastName: 'TSIMBA', firstName: 'Fanilo Dylan', usualName: 'Dylan' }], roster });
  assert.equal(b[0].student, 'TSIMBA Fanilo Dylan'); assert.equal(b[0].displayName, 'TSIMBA Fanilo Dylan');
  assert.equal(b[0].rows[0].teacher, 'Jacinthe');
  assert.equal(teacherFirst({ names: { x: 'Hery RAKOTO' } }, 'x'), 'Hery');
});

test('Matière partagée : un seul professeur écrit l\'appréciation, notes toujours à 50/50', async () => {
  const { servicesFor } = await import('../src/online/roster.js');
  const { buildClassBulletins } = await import('../src/rules/onlineBulletins.js');
  const roster = { students: [{ cls: '1re Générale', lastName: 'RABE', firstName: 'Aina' }], services: { a: [{ subject: 'Enseignement scientifique', classes: ['1re Générale'] }], b: [{ subject: 'Enseignement scientifique', classes: ['1re Générale'] }] },
    names: { a: 'Jacinthe R', b: 'Hery H' }, writers: { '1re Générale|Enseignement scientifique': 'a' } };
  assert.equal(servicesFor(roster, 'b')[0].noAppreciation, true); assert.equal(servicesFor(roster, 'a')[0].noAppreciation, false);
  const k = '1re Générale|Enseignement scientifique'; const ev = (id) => ({ [k]: [{ id, scale: 20, coef: 1, normalize: true }] });
  const carnets = { a: { evaluations: ev('x'), grades: { [k]: { 'RABE Aina': { x: '10' } } }, comments: { [`${k}:RABE Aina`]: { text: 'Texte A', validated: true } } },
    b: { evaluations: ev('y'), grades: { [k]: { 'RABE Aina': { y: '14' } } }, comments: { [`${k}:RABE Aina`]: { text: 'Texte B', validated: true } } } };
  const row = buildClassBulletins({ cls: '1re Générale', students: [{ cls: '1re Générale', lastName: 'RABE', firstName: 'Aina' }], roster, carnets })[0].rows[0];
  assert.equal(row.avg, 12); assert.equal(row.appreciation, 'Texte A');
});

test('Classe commune : les deux gardent la classe, minimum compté à deux, une seule moyenne sur tous les devoirs', async () => {
  const { servicesFor, takenFrom } = await import('../src/online/roster.js');
  const { buildClassBulletins } = await import('../src/rules/onlineBulletins.js');
  const k = '6e|Espagnol';
  const roster = { students: [{ cls: '6e', lastName: 'A', firstName: 'B' }], services: { h: [{ subject: 'Espagnol', classes: ['6e'] }], y: [{ subject: 'Espagnol', classes: ['6e'] }] }, names: { h: 'Jacinthe', y: 'Hery' },
    claims: { y: { [`n:${k}`]: { count: 1 }, [`app:${k}`]: { at: '2026-11-17T08:00:00Z' } }, h: { [`n:${k}`]: { count: 2 } } } };
  const sh = servicesFor(roster, 'h')[0];
  assert.equal(sh.common, true); assert.equal(sh.otherCount, 1); assert.equal(sh.noAppreciation, true); assert.equal(sh.writer, 'y');
  assert.equal(takenFrom(roster, 'h').length, 0);
  const ev = (ids) => ({ [k]: ids.map((id) => ({ id, scale: 20, coef: 1, normalize: true })) });
  const carnets = { h: { evaluations: ev(['a', 'b']), grades: { [k]: { 'A B': { a: '10', b: '10' } } } }, y: { evaluations: ev(['a']), grades: { [k]: { 'A B': { a: '16' } } }, comments: { [`${k}:A B`]: { text: 'Bien', validated: true } } } };
  const row = buildClassBulletins({ cls: '6e', students: [{ cls: '6e', lastName: 'A', firstName: 'B' }], roster, carnets })[0].rows[0];
  assert.equal(row.avg, 12); // (10 + 10 + 16) / 3, pas 50/50
  assert.equal(row.appreciation, 'Bien');
  const chosen = { ...roster, owners: { [k]: 'h' } }; // la Direction confie à une seule personne
  assert.equal(servicesFor(chosen, 'y').length, 0);
});

test('Accès : message selon le profil, objet « Première connexion », Gmail de l\'école', async () => {
  const { accessMessage, accessGmail, welcomeFor, welcomeGroup, WELCOMES } = await import('../src/rules/logins.js');
  assert.equal(welcomeGroup(['ELEVE']), 'ELEVE'); assert.equal(welcomeGroup(['BUREAU']), 'PERSONNEL'); assert.equal(welcomeGroup(['PROFESSEUR']), 'PROFESSEUR');
  assert.doesNotMatch(welcomeFor({}, 'ELEVE'), /saisie des notes/); assert.doesNotMatch(welcomeFor({}, 'PERSONNEL'), /saisie des notes/);
  assert.equal(welcomeFor('Ancien texte', 'PROFESSEUR'), 'Ancien texte'); assert.equal(welcomeFor('Ancien texte', 'ELEVE'), WELCOMES.ELEVE);
  const m = accessMessage({ first: 'Capucine', login: 'ex.capucine', code: 'abcde234' }, 'https://chateaubriand.pro/ent/', 'Bienvenue !');
  assert.match(m, /^Bonjour Capucine,/); assert.match(m, /Code provisoire : abcde234/);
  const g = decodeURIComponent(accessGmail('k@x.mg', m));
  assert.match(g, /authuser=chateaubetamatave@gmail\.com/); assert.match(g, /su=ENT Chateaubriand — Première connexion/); assert.match(g, /to=k@x\.mg/);
});

test('Vie de l\'école pour les élèves : seulement le publié, adressé aux élèves, par classe', async () => {
  const { buildNews, newsFor } = await import('../src/online/schoolNews.js');
  const au = (roles, scope = 'ALL', values = []) => ({ roles, site: 'TMV', scope, values });
  const n = buildNews(
    [{ id: 'p1', title: 'A', date: '2026-11-01', photos: ['x'], status: 'PUBLIEE', reactions: { '❤️': ['Paul'] } }, { id: 'p2', title: 'B', date: '2026-11-02', photos: ['x'], status: 'EN_ATTENTE' }],
    [{ id: 'a1', title: 'Élèves', status: 'PUBLIEE', audience: au(['ELEVE']) }, { id: 'a2', title: 'Parents', status: 'PUBLIEE', audience: au(['PARENT']) },
      { id: 'a3', title: 'Brouillon', status: 'BROUILLON', audience: au(['ELEVE']) }, { id: 'a4', title: '6e', status: 'PUBLIEE', audience: au(['ELEVE'], 'LEVEL', ['6e']) }],
  );
  assert.deepEqual(n.posts.map((p) => p.id), ['p1']);
  assert.equal(n.posts[0].reactions, undefined);
  assert.deepEqual(n.annonces.map((a) => a.id), ['a1', 'a4']);
  assert.deepEqual(newsFor(n, 'Terminale STMG').map((a) => a.id), ['a1']);
  assert.deepEqual(newsFor(n, '6e').map((a) => a.id).sort(), ['a1', 'a4']);
});

import { blancPartsFor, bacProjection as projSit, fullBacTranscript as fullSit } from '../src/rules/mockExam.js';
test('situation à l\'examen : redoublant dispensé des maths anticipées, changement de voie (tout en Terminale)', () => {
  const official = { FR_E: 8, FR_O: 12, SGN: 2, HG: 11, EMC: 14, MA: 9, LVA: 13, LVB: 12 }; // pas de MA_EA
  const blanc = { PHI: 10, MSGN: 16, DE: 11, GO: 12, HG: 10, EMC: 12, MA: 10, LVA: 14, LVB: 11, EPS: 15 };
  // redoublant : complet sans l'épreuve anticipée, total sur 98
  const r = fullSit('BAC_STMG', { official, blanc, situation: 'REDOUBLANT' });
  assert.equal(r.total, 98);
  assert.ok(r.complete);
  assert.equal(r.coef, 98);
  const ma = r.sections[0].rows.find((x) => x.id === 'MA_EA');
  assert.ok(ma.dispensed);
  assert.match(r.note, /dispensé/);
  assert.equal(projSit('BAC_STMG', { official, blanc, situation: 'REDOUBLANT' }).total, 98);
  // sans situation, le même élève serait « incomplet » (MA_EA manquante)
  assert.equal(fullSit('BAC_STMG', { official, blanc }).complete, false);
  // changement de voie : les épreuves de 1re viennent du bac blanc (P1_…), pas des notes officielles
  const parts = blancPartsFor('BAC_STMG', 'TOUT_EN_TLE').map((p) => p.id);
  assert.ok(parts.includes('P1_FR_E') && !parts.includes('P1_MA_EA'));
  const all = { ...blanc, P1_FR_E: 9, P1_FR_O: 11, P1_SGN: 12, P1_HG: 10, P1_EMC: 13, P1_MA: 8, P1_LVA: 12, P1_LVB: 10 };
  const c = fullSit('BAC_STMG', { official: { FR_E: 20 }, blanc: all, situation: 'TOUT_EN_TLE' });
  assert.ok(c.complete);
  assert.equal(c.total, 98);
  assert.equal(c.officialMissing, false);
  assert.equal(c.sections[0].rows.find((x) => x.inFirst === 'FR_E').mark, 9); // la note du bac blanc, pas l'officielle
  const p = projSit('BAC_STMG', { official: {}, blanc: all, situation: 'TOUT_EN_TLE' });
  assert.equal(p.acquiredCoef, 0);
  assert.ok(p.complete);
});

import { lastReceiptNumbers } from '../src/rules/billing.js';
test('reçus : la numérotation suit le journal des reçus (continue, sans doublon, annulés compris)', () => {
  assert.deepEqual(lastReceiptNumbers([]), { ECOLAGE: 0, FRAIS_ANNEXES: 0, DROITS_EXAMEN: 0 });
  const r = [{ number: 'ECO-TMV-00003' }, { number: 'ECO-TMV-00007', status: 'ANNULE' }, { number: 'ANX-TMV-00002' }, { number: 'PAY-0375' }];
  assert.deepEqual(lastReceiptNumbers(r), { ECOLAGE: 7, FRAIS_ANNEXES: 2, DROITS_EXAMEN: 0 });
  assert.equal(lastReceiptNumbers(r, { ECOLAGE: 412 }).ECOLAGE, 412);
});

test('restauration : la sauvegarde remet ce qui manque sans rien effacer ni remplacer de ce qui a été saisi depuis', async () => {
  const { unionKeep } = await import('../src/online/shared.js');
  const server = [{ id: 'r1', status: 'ANNULE' }, { id: 'r3', status: 'VALIDE' }]; // r3 : saisi après la sauvegarde
  const backup = [{ id: 'r1', status: 'VALIDE' }, { id: 'r2', status: 'VALIDE' }]; // r2 : perdu sur le serveur
  assert.deepEqual(unionKeep(server, backup), [{ id: 'r1', status: 'ANNULE' }, { id: 'r3', status: 'VALIDE' }, { id: 'r2', status: 'VALIDE' }]);
  assert.deepEqual(unionKeep({ a: 1, list: [] }, { a: 2, b: 3, list: [{ id: 'x' }] }), { a: 1, b: 3, list: [{ id: 'x' }] });
  assert.equal(unionKeep(undefined, 5), 5);
});

test('nouvel élève : une inscription déjà payée fait foi, même sans date d\'entrée', async () => {
  const { isNewStudent } = await import('../src/rules/billing.js');
  assert.equal(isNewStudent({ isNew: false, paid: ['INSCRIPTION', 'ECO-9'] }), true);
  assert.equal(isNewStudent({ isNew: true, paid: ['REINSCRIPTION'] }), false);
  assert.equal(isNewStudent({ isNew: true, paid: [] }), true);
  assert.equal(isNewStudent({ isNew: false, paid: [] }), false);
});

test('vie scolaire de l\'élève : seulement la sienne, mesures annulées retirées, résumé', async () => {
  const { lifeOf, lifeSummary } = await import('../src/rules/studentLife.js');
  const l = lifeOf('RABE Fy', {
    attendance: [{ student: 'RABE Fy', date: '2026-11-10', kind: 'ABSENCE', justified: false }, { student: 'RABE Fy', date: '2026-11-12', kind: 'RETARD' }, { student: 'ZAFY Lova', date: '2026-11-10', kind: 'ABSENCE' }],
    passport: { forgets: [{ student: 'RABE Fy', date: '2026-11-11', kind: 'Carnet de liaison' }], colles: [{ student: 'RABE Fy', when: '2026-11-18T13:00', hours: 1, status: 'A_FAIRE', reason: '3 retards' }] },
    sanctions: [{ student: 'RABE Fy', date: '2026-11-11', measure: 'AVERTISSEMENT', reason: 'Répond au professeur' }, { student: 'RABE Fy', date: '2026-11-12', measure: 'BLAME', reason: 'x', cancelled: { at: '2026-11-13' } }],
  });
  assert.equal(l.absences.length, 1); assert.equal(l.retards.length, 1); assert.equal(l.oublis.length, 1);
  assert.deepEqual(l.mesures.map((m) => m.label), ['Avertissement']);
  assert.equal(lifeSummary(l), '1 absence · 1 retard · 1 oubli · 1 punition ou sanction · 1 colle à faire');
});

test('nom court d\'un élève (écrans internes) : initiale du nom + premier prénom', async () => {
  const { studentLabel } = await import('../src/studentNames.js');
  assert.equal(studentLabel('RAVELO-TEST Aina Lova'), 'R. Aina');
  assert.equal(studentLabel('EXEMPLE DUPONT Éléa Marie'), 'E. Éléa');
  assert.equal(studentLabel('Mme Camomille'), 'Mme Camomille'); // pas un nom d'élève : inchangé
  assert.equal(studentLabel(''), '');
});

test('programmes : base officielle par niveau, programmation par trimestre, retard calculé', async () => {
  const { officialProgram, programLevel } = await import('../src/data/officialPrograms.js');
  const { progressOf, termOf, partsFor } = await import('../src/rules/programPlan.js');
  assert.equal(programLevel('Terminale STMG'), 'Tle STMG'); assert.equal(programLevel('1re Générale'), '1re G');
  assert.ok(officialProgram('Histoire-géographie', '3e').items.length >= 6);
  assert.equal(officialProgram('Philosophie', 'Terminale STMG').items.includes('La technique'), true);
  assert.equal(termOf('2026-11-26'), 'T1'); assert.equal(termOf('2027-02-10'), 'T2'); assert.equal(termOf('2027-05-02'), 'T3');
  const parts = partsFor('Mathématiques', '4e');
  const data = { plans: { '4e|Mathématiques': { terms: { [parts[0]]: 'T1', [parts[1]]: 'T1', [parts[2]]: 'T2' } } }, done: { '4e|Mathématiques': { [parts[0]]: '2026-10-01' } } };
  const inT2 = progressOf('4e', 'Mathématiques', data, '2027-02-01');
  assert.deepEqual(inT2.late, [parts[1]]); assert.equal(inT2.state, 'RETARD'); assert.equal(inT2.due, 3);
  const corrected = partsFor('Mathématiques', '4e', { base: { 'Mathématiques|4e': ['A', 'B'] } });
  assert.deepEqual(corrected, ['A', 'B']);
});

import { siblingIdsOf, linkSiblings, unlinkSibling } from '../src/rules/siblings.js';
test('fratries : liées à la main, fusionnées, déliées sans toucher les autres', () => {
  let g = linkSiblings([], 'a', 'b');
  assert.deepEqual(siblingIdsOf(g, 'a'), ['b']);
  g = linkSiblings(g, 'c', 'b'); // c rejoint la fratrie de b
  assert.deepEqual(siblingIdsOf(g, 'c').sort(), ['a', 'b']);
  g = linkSiblings(g, 'd', 'e');
  assert.equal(g.length, 2);
  g = linkSiblings(g, 'a', 'e'); // deux fratries réunies
  assert.equal(g.length, 1); assert.equal(siblingIdsOf(g, 'd').length, 4);
  g = unlinkSibling(g, 'e');
  assert.deepEqual(siblingIdsOf(g, 'e'), []); assert.equal(siblingIdsOf(g, 'a').length, 3);
  assert.deepEqual(unlinkSibling(linkSiblings([], 'x', 'y'), 'x'), []); // une fratrie d'un seul élève disparaît
  assert.deepEqual(linkSiblings([], 'x', 'x'), []);
});

import { isRealChange } from '../src/rules/textChange.js';
test('corrections : la forme ne compte pas, le fond oui', () => {
  assert.equal(isRealChange('bon trimestre continuez ainsi', 'Bon trimestre, continuez ainsi.'), false);
  assert.equal(isRealChange('Eleve serieux et apliqué.', 'Élève sérieux et appliqué.'), false); // accents + faute de frappe
  assert.equal(isRealChange('Des progrés en orale', 'Des progrès en oral.'), false);
  assert.equal(isRealChange('Ensemble satisfaisant', 'Ensemble  satisfaisant !'), false);
  assert.equal(isRealChange('Bon travail.', 'Travail insuffisant.'), true);
  assert.equal(isRealChange('Bon trimestre.', 'Bon trimestre, mais attention aux bavardages.'), true);
  assert.equal(isRealChange('Élève sérieux.', 'Élève discret.'), true);
  assert.equal(isRealChange('', 'Bon trimestre.'), true);
});

test('relances, règle de l\'école : rappel 2 semaines, relance le mois fini, avertissement 1 mois ½, mise à pied 2 mois', () => {
  const sch = dunningSchedule('2026-11-05', S);
  // avertissement le 20/12 : vacances de Noël → premier jour de classe (4 janvier)
  assert.deepEqual(sch, { due: '2026-11-05', rappel: '2026-11-19', relance: '2026-12-01', warning: '2027-01-04', suspension: '2027-01-05' });
  assert.equal(stageOn('2026-11-18', sch, S), 'DANS_LES_DELAIS');
  assert.equal(stageOn('2026-11-27', sch, S), 'RAPPEL');
  assert.equal(stageOn('2026-12-02', sch, S), 'RELANCE');
  assert.equal(stageOn('2026-12-21', sch, S), 'RELANCE'); // pas de lettre pendant les vacances
  assert.equal(stageOn('2027-01-04', sch, S), 'AVERTISSEMENT');
  assert.equal(stageOn('2027-01-05', sch, S), 'A_VALIDER');
  const oct = dunningSchedule('2026-10-05', S); // octobre impayé, vu le 27 novembre : avertissement
  assert.equal(stageOn('2026-11-27', oct, S), 'AVERTISSEMENT');
  assert.equal(addMonths('2027-01-31', 2), '2027-03-31'); // fin de mois tenue
  assert.equal(dunningSchedule('2026-12-05', S).relance, '2027-01-04'); // 1er janvier férié, vacances → rentrée
  assert.equal(dunningStages(S).length, 4);
  // dernier mois du plan : délais courts en jours comptés, comme avant
  assert.equal(dunningSchedule('2027-05-05', S, { lastMonth: true }).rappel, undefined);
});

import { buildMenu, hubOf, MENU_LAYOUT } from '../src/rules/menuLayout.js';
test('menu court : regroupe sans rien perdre', () => {
  const s = (id, label = id) => ({ id, label, screen: () => null });
  const shown = [{ group: 'X', items: [s('dashboard', 'Mes décisions'), s('signatures'), s('messages'), s('vs'), s('care', 'Soins (secrétariat)'), s('accounting'), s('extra')] }];
  const menu = buildMenu(MENU_LAYOUT.DIRECTION, shown);
  const flat = menu.flatMap((g) => g.items);
  const accueil = flat.find((i) => i.id === 'hub:accueil');
  assert.deepEqual(accueil.tabs.map((t) => [t.id, t.label]), [['dashboard', 'Mes décisions'], ['signatures', 'signatures']]);
  assert.equal(flat.find((i) => i.id === 'hub:vie-scolaire').tabs[1].label, 'Soins');
  assert.ok(flat.some((i) => i.id === 'accounting')); // écran seul
  assert.equal(menu.at(-1).group, 'Autres'); assert.equal(menu.at(-1).items[0].id, 'extra'); // jamais perdu
  // rubrique avec un seul écran visible : l'écran lui-même
  const one = buildMenu(MENU_LAYOUT.DIRECTION, [{ group: 'X', items: [s('vs')] }]);
  assert.equal(one[0].items[0].id, 'vs');
  assert.equal(hubOf(menu, 'care').id, 'hub:vie-scolaire');
  assert.equal(hubOf(menu, 'accounting'), null);
  // chaque identifiant n'apparaît qu'une fois par profil
  Object.values(MENU_LAYOUT).forEach((layout) => {
    const ids = layout.flatMap((g) => g.items.flatMap((e) => (typeof e === 'string' ? [e] : e.tabs.map((t) => (Array.isArray(t) ? t[0] : t)))));
    assert.equal(new Set(ids).size, ids.length);
  });
});

import { parseIneList, matchIne } from '../src/rules/ine.js';
test('INE : liste collée, version ignorée, rattachement par date de naissance et nom ou prénoms', () => {
  const text = '01234567890\t002 Version 01\tTESTA\tLova Fy\t10/10/2009\t1E\tInscrit\tSTMG\n'
    + '01234567891\t001 Version 02\tTESTB\tAina Kanto\t05/03/2010\t\tInscrit\tGénéral 01234567892\t003 Version 01\tAUTRE NOM\tMiora Soa\t01/01/2009\t\tInscrit\tSTMG\n'
    + '01234567890\t002 Version 02\tTESTA\tLova Fy\t10/10/2009\t1E\tInscrit\tSTMG\n'
    + '09999999999\t001 Version 01\tTANA\tInconnu\t02/02/2010\t\tInscrit\tSTMG';
  const list = parseIneList(text);
  assert.deepEqual(list.map((x) => x.ine), ['01234567890', '01234567891', '01234567892', '09999999999']); // doublon de version ignoré
  assert.equal(list[0].birthDate, '2009-10-10');
  const profiles = [{ id: 'a', lastName: 'TESTA', firstName: 'Lova Fy', birthDate: '2009-10-10' }, { id: 'b', lastName: 'TESTB', firstName: 'Aina Kanto', birthDate: '2010-03-05' },
    { id: 'c', lastName: 'NOUVEAU', firstName: 'Miora Soa', birthDate: '2009-01-01' }, { id: 'd', lastName: 'TESTA', firstName: 'Lova Fy', birthDate: '2011-01-01' }];
  const r = matchIne(list, profiles);
  assert.deepEqual(r.matched.map((x) => [x.id, x.ine]), [['a', '01234567890'], ['b', '01234567891'], ['c', '01234567892']]); // c : nom changé, prénoms et date identiques
  assert.deepEqual(r.unknown.map((x) => x.ine), ['09999999999']);
  // même nom complet, date différente : rattaché avec l'écart signalé
  const r2 = matchIne(parseIneList('01234567893\t002 Version 01\tTESTE\tNiry Soa\t15/04/2007\t\tInscrit\tSTMG'), [{ id: 'e', lastName: 'TESTE', firstName: 'Niry Soa', birthDate: '2007-07-15' }]);
  assert.equal(r2.matched[0].id, 'e'); assert.equal(r2.matched[0].dateMismatch, '2007-07-15');
});

import { termOfDate, bulletinTermAt, termClosed, carnetForTerm } from '../src/rules/terms.js';
test('trimestres : date de l\'évaluation, bulletin du trimestre arrêté, fermeture de la saisie', () => {
  assert.equal(termOfDate('2026-11-27'), 'T1'); assert.equal(termOfDate('2026-11-30'), 'T2'); assert.equal(termOfDate('2027-03-08'), 'T2'); assert.equal(termOfDate('2027-03-22'), 'T3');
  assert.equal(bulletinTermAt('2026-11-20').id, 'T1'); assert.equal(bulletinTermAt('2026-12-02').id, 'T1'); assert.equal(bulletinTermAt('2027-03-22').id, 'T2');
  assert.equal(termClosed('T1', new Date('2026-12-07T23:59:00+03:00')), false);
  assert.equal(termClosed('T1', new Date('2026-12-08T00:00:00+03:00')), true);
  assert.equal(termClosed('T1', new Date('2026-12-08T10:00:00+03:00'), { T1: ['p1'] }, 'p1'), false); // rouvert pour lui
  assert.equal(termClosed('T1', new Date('2026-12-08T10:00:00+03:00'), { T1: ['ALL'] }, 'p2'), false);
  assert.equal(termClosed('T2', new Date('2027-03-26T18:00:00+03:00')), false); assert.equal(termClosed('T2', new Date('2027-03-27T08:00:00+03:00')), true); // échéance : vendredi 26 mars au soir
  const c = { evaluations: { s: [{ id: 'a', date: '2026-11-20' }, { id: 'b', date: '2026-12-01' }] }, comments: { 's:X': { text: 'T1' } }, byTerm: { T2: { comments: { 's:X': { text: 'T2' } } } } };
  assert.deepEqual(carnetForTerm(c, 'T1').evaluations.s.map((e) => e.id), ['a']);
  assert.equal(carnetForTerm(c, 'T1').comments['s:X'].text, 'T1');
  assert.deepEqual(carnetForTerm(c, 'T2').evaluations.s.map((e) => e.id), ['b']);
  assert.equal(carnetForTerm(c, 'T2').comments['s:X'].text, 'T2');
});

import { minimumNoticeDue } from '../src/data/minimumNotice.js';
test('message « notes minimum » : à partir du jour choisi, jusqu\'à la fermeture', () => {
  const base = { count: 2, min: 4, validated: false, from: '2026-12-04', stop: '2026-12-07' };
  assert.equal(minimumNoticeDue({ ...base, date: '2026-12-03' }), false);
  assert.equal(minimumNoticeDue({ ...base, date: '2026-12-04' }), true);
  assert.equal(minimumNoticeDue({ ...base, date: '2026-12-08' }), false);
  assert.equal(minimumNoticeDue({ ...base, count: 4, date: '2026-12-05' }), false);
});

import { gradebookTodo } from '../src/rules/teacherTodo.js';
test('à faire du professeur : devoirs manquants et appréciations', () => {
  const sv = [{ id: 'a', cls: '6e', subject: 'Maths', students: ['X', 'Y'] }, { id: 'b', cls: '5e', subject: 'Maths', students: ['Z'] }];
  const c = { evaluations: { a: [{ id: 1 }, { id: 2 }], b: [1, 2, 3, 4].map((id) => ({ id })) }, comments: { 'a:X': { text: 'Bien.', validated: false }, 'b:Z': { text: 'Ok.', validated: true } } };
  const r = gradebookTodo(sv, c, () => 4);
  assert.equal(r.length, 2); assert.equal(r[1].noComps, true); // 5e : seules les compétences manquent
  assert.deepEqual([r[0].missingEvals, r[0].toWrite, r[0].toValidate, r[0].noComps], [2, 1, 1, true]);
  assert.equal(gradebookTodo([sv[1]], { ...c, myComps: { b: ['Calculer'] } }, () => 4).length, 0);
});

test('minimum de notes : 3 en mandarin et en EPS, 4 ailleurs', async () => {
  const { minEvaluationsFor } = await import('../src/rules/grading.js');
  assert.equal(minEvaluationsFor({ subject: 'Mandarin' }, 4), 3);
  assert.equal(minEvaluationsFor({ subject: 'EPS' }, 4), 3);
  assert.equal(minEvaluationsFor({ subject: 'Mathématiques' }, 4), 4);
});

test('codes de saisie : ABS0 et NR0 comptent zéro, NR et INAP ne comptent pas', async () => {
  const { cellValue } = await import('../src/rules/grading.js');
  assert.deepEqual([cellValue('ABS0', 20).value, cellValue('ABS0', 20).counted], [0, true]);
  assert.deepEqual([cellValue('nr0', 20).value, cellValue('nr0', 20).counted], [0, true]);
  assert.equal(cellValue('NR', 20).counted, false);
  assert.equal(cellValue('INAP', 20).counted, false);
  assert.equal(cellValue('ABS', 20).counted, false);
});

import { mergeStudentInCarnet } from '../src/rules/studentMerge.js';
test('fusion d\'un doublon dans un carnet : notes et appréciation passent sur la bonne fiche sans rien écraser', () => {
  const c = { grades: { s1: { 'X Mathis': { e1: '12', e2: '8' }, 'X Mathias': { e2: '9' } } }, comments: { 's1:X Mathis': { text: 'Bien.' } } };
  const r = mergeStudentInCarnet(c, 'X Mathis', 'X Mathias');
  assert.deepEqual(r.grades.s1['X Mathias'], { e2: '9', e1: '12' });
  assert.equal(r.grades.s1['X Mathis'], undefined);
  assert.equal(r.comments['s1:X Mathias'].text, 'Bien.');
  assert.equal(mergeStudentInCarnet(c, 'Y', 'Z'), c);
});

test('fiches : un élève arrivé dans l\'import après les premières modifications apparaît quand même', async () => {
  const store = {}; globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  store['ent-import-v1'] = JSON.stringify({ importedAt: 'x', students: [{ id: 'a', lastName: 'X', firstName: 'Un', cls: '6e' }, { id: 'b', lastName: 'X', firstName: 'Deux', cls: '6e' }], profiles: [{ id: 'a', lastName: 'X', firstName: 'Un', cls: '6e' }] });
  const { loadProfiles } = await import('../src/profilesStore.js');
  assert.deepEqual(loadProfiles().map((p) => p.id), ['a', 'b']);
});

test('les 6e ont la rentrée 2026 comme entrée dans l\'établissement', async () => {
  const { withEntry } = await import('../src/rules/documents.js');
  assert.equal(withEntry({ cls: '6e', enteredOn: '' }).enteredOn, '2026-09-01');
  assert.equal(withEntry({ cls: '6e', enteredOn: '2021-09-01' }).enteredOn, '2026-09-01');
  assert.equal(withEntry({ cls: '6e', enteredOn: '2026-11-16' }).enteredOn, '2026-11-16');
  assert.equal(withEntry({ cls: '5e', enteredOn: '2023-09-04' }).enteredOn, '2023-09-04');
});

test('deux fiches au même identifiant : la seconde en reçoit un autre (ouvrir et fusionner restent possibles)', async () => {
  const { uniqueIds } = await import('../src/profilesStore.js');
  const out = uniqueIds([{ id: 'A', n: 1 }, { id: 'A', n: 2 }, { id: 'B' }, { id: 'A', n: 3 }]);
  assert.deepEqual(out.map((p) => p.id), ['A', 'A~2', 'B', 'A~3']);
});


test('ordre d\'inscription : classe puis numéro, sans numéro à la fin', async () => {
  const { byNumber, numKey } = await import('../src/rules/studentList.js');
  assert.equal(numKey('2NDE-014'), 14);
  const l = byNumber([{ cls: '2de', number: '2NDE-010', lastName: 'B' }, { cls: '2de', lastName: 'A' }, { cls: '2de', number: '2NDE-002', lastName: 'Z' }]);
  assert.deepEqual(l.map((p) => p.lastName), ['Z', 'B', 'A']);
});

test('élève inscrit dans l\'ENT après l\'import : envoyé aux professeurs avec les autres', async () => {
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const { saveImport, currentStudents } = await import('../src/importStore.js');
  saveImport({ students: [{ id: 'A', cls: '6e', lastName: 'X', firstName: 'a' }], profiles: [{ id: 'A', cls: '6e', lastName: 'X', firstName: 'a' }, { id: 'f1', cls: '2de', lastName: 'Y', firstName: 'b' }, { id: 'f2', cls: '2de', lastName: 'Z', firstName: 'c', deleted: true }] });
  assert.deepEqual(currentStudents().map((s) => s.id), ['A', 'f1']);
});

test('spécialités : seulement en 1re et Terminale générales', async () => {
  const { subjectForClass } = await import('../src/rules/timetableImport.js');
  const { shortSubject } = await import('../src/rules/timetableGrid.js');
  assert.equal(subjectForClass('Spécialité Mathématiques', '2de'), 'Mathématiques');
  assert.equal(subjectForClass('Spécialité Mathématiques', 'Terminale STMG'), 'Mathématiques');
  assert.equal(subjectForClass('Spécialité Mathématiques', '1re Générale'), 'Spécialité Mathématiques');
  assert.equal(shortSubject({ subject: 'Spécialité Physique-Chimie', cls: '2de' }), 'P-C');
  assert.equal(shortSubject({ subject: 'Spécialité SVT', cls: 'Terminale Générale' }), 'Spé SVT');
});

test('fiche Excel de notes : relue, vérifiée, ajoutée sans écraser', async () => {
  const { ficheSheet, readFiche, mergeFiche } = await import('../src/rules/gradeFiche.js');
  const sheet = ficheSheet({ cls: '5e', subject: 'EPS', serviceId: '5e|EPS', students: [{ num: '1', name: 'A Un' }, { num: '2', name: 'B Deux' }] });
  const rows = sheet.rows.map((r) => r.map((c) => (c && typeof c === 'object' ? String(c.v ?? '') : String(c ?? ''))));
  const at = (label) => rows.find((r) => r[1] === label);
  at('Date (JJ/MM)')[2] = '12/10'; at('Intitulé')[2] = 'Course'; at('Coefficient')[2] = '2';
  at('Date (JJ/MM)')[3] = '30/12'; // hors trimestre
  const body = rows.slice(rows.findIndex((r) => r[0] === 'N°') + 1);
  body[0][2] = '14.5'; body[1][2] = 'DISP'; body[0][3] = '10';
  const f = readFiche(rows, { students: ['A Un', 'B Deux'], eps: true, term: { start: '2026-09-01', stop: '2026-11-27' }, types: ['DS'] });
  assert.equal(f.serviceId, '5e|EPS');
  assert.equal(f.evaluations.length, 1);
  assert.equal(f.evaluations[0].date, '2026-10-12');
  assert.deepEqual(f.grades, { 'A Un': { 2: '14,5' }, 'B Deux': { 2: 'DISP' } });
  assert.equal(f.errors.length, 1);
  const m = mergeFiche({ evaluations: [{ id: 'e1', date: '2026-10-12', title: 'Course' }], grades: { 'A Un': { e1: '12' } } }, f);
  assert.equal(m.added, 0); assert.equal(m.filled, 1); assert.equal(m.kept, 1);
  assert.equal(m.grades['A Un'].e1, '12'); assert.equal(m.grades['B Deux'].e1, 'DISP');
  const noEps = readFiche(rows, { students: ['A Un', 'B Deux'], eps: false, term: { start: '2026-09-01', stop: '2026-11-27' } });
  assert.ok(noEps.errors.some((e) => /EPS/.test(e)));
});

test('fiche par classe : matière à écrire, code de la classe', async () => {
  const { ficheSheet, readFiche } = await import('../src/rules/gradeFiche.js');
  const sh = ficheSheet({ cls: '6e', subject: '', students: [{ num: '', name: 'A Un' }] });
  const rows = sh.rows.map((r) => r.map((c) => (c && typeof c === 'object' ? String(c.v ?? '') : String(c ?? ''))));
  assert.match(rows[0][0], /Matière : _+/);
  assert.equal(readFiche(rows, { students: ['A Un'] }).serviceId, '6e|');
});

test('relevé Excel des absences : totaux du bulletin en demi-journées', async () => {
  const { releveTotals, halfDays } = await import('../src/rules/absenceReleve.js');
  const d = (iso) => String(Math.round((Date.parse(iso) - Date.UTC(1899, 11, 30)) / 864e5));
  assert.equal(halfDays(Number(d('2026-11-04')), Number(d('2026-11-06'))), 5); // mercredi matin + jeudi + vendredi
  const H = ['Date (ou début)', "Jusqu'au", 'Élève', 'Classe', 'Type', 'Demi-journée', 'Justifiée', 'Source'];
  const rows = [H,
    [d('2026-11-04'), d('2026-11-06'), 'A Un', '6e', 'Absence', '', '', ''],              // ticket = justifiée : 5
    [d('2026-11-16'), '', 'A Un', '6e', 'Absence', '', 'Non', ''],                         // ticket marqué « Non » : non justifiée
    [d('2026-11-05'), '', 'A Un', '6e', 'Absence', 'Journée', '', 'Cahier de textes'],   // déjà sur le ticket : non compté
    [d('2026-11-10'), '', 'A Un', '6e', 'Absence', 'Matin', 'Oui', 'Cahier de textes'],  // cahier seul : non justifiée
    ['', '', 'A Un', '6e', 'Absence', '', '', ''],                                         // ticket sans date : compté
    [d('2026-11-12'), '', 'A Un', '6e', 'Retard', '', '', 'Constaté (Direction)']];
  const r = releveTotals(rows);
  assert.deepEqual(r.totals['A Un'], { justified: 6, unjustified: 2, late: 1 });
  assert.equal(r.skipped, 1);
});

test('absent à une évaluation sans ticket : demi-journée non justifiée', async () => {
  const { evaluationAbsences, evaluationGaps } = await import('../src/rules/absenceReleve.js');
  const carnets = [{ value: { evaluations: { '2de|Maths': [{ id: 'e1', date: '2026-10-05' }, { id: 'e2', date: '2026-10-12' }, { id: 'e3', date: '2026-12-01' }] },
    grades: { '2de|Maths': { 'A Un': { e1: 'ABS', e2: 'abs0', e3: 'ABS' }, 'B Deux': { e1: '12' } } } } }];
  const abs = evaluationAbsences(carnets, { from: '2026-09-01', to: '2026-11-27' });
  assert.deepEqual(abs, [{ student: 'A Un', date: '2026-10-05' }, { student: 'A Un', date: '2026-10-12' }]);
  const d = (iso) => Math.round((Date.parse(iso) - Date.UTC(1899, 11, 30)) / 864e5);
  const lines = [{ who: 'A Un', type: 'Absence', from: d('2026-10-04'), to: d('2026-10-06') }];
  assert.deepEqual(evaluationGaps(lines, abs), [{ student: 'A Un', date: '2026-10-12' }]);
});

test('fiche commune (6e+5e) et page des appréciations', async () => {
  const { ficheSheet, appreciationSheet, readFiche, readAppreciations, codeMatches } = await import('../src/rules/gradeFiche.js');
  const students = [{ num: '1', name: 'A Six', cls: '6e' }, { num: '1', name: 'B Cinq', cls: '5e' }];
  const plain = (sh) => sh.rows.map((r) => r.map((c) => (c && typeof c === 'object' ? String(c.v ?? '') : String(c ?? ''))));
  const rows = plain(ficheSheet({ classes: ['6e', '5e'], subject: '', students }));
  assert.ok(rows.some((r) => r[0] === 'Classe' && r[1] === '5e'));
  rows.find((r) => r[1] === 'Date (JJ/MM)')[2] = '12/10';
  rows.find((r) => r[1] === 'B Cinq')[2] = '15';
  rows.find((r) => r[1] === 'Date (JJ/MM)')[3] = '13/10';
  rows.find((r) => r[1] === 'A Six')[3] = '11';
  const f6 = readFiche(rows, { students: ['A Six'] });
  assert.equal(f6.serviceId, '6e+5e|');
  assert.ok(codeMatches(f6.serviceId, { cls: '6e', id: '6e|Anglais' }));
  assert.ok(!codeMatches(f6.serviceId, { cls: '4e', id: '4e|Anglais' }));
  assert.equal(f6.evaluations.length, 1); // le devoir noté seulement pour les 5e n'est pas créé en 6e
  assert.deepEqual(f6.grades, { 'A Six': { 3: '11' } });
  assert.equal(f6.errors.length, 0);
  const ap = plain(appreciationSheet({ classes: ['6e', '5e'], students }));
  ap.find((r) => r[1] === 'A Six')[2] = 'Bon travail régulier. Il doit participer davantage.';
  assert.deepEqual(readAppreciations(ap, { students: ['A Six'] }), { code: '6e+5e|', comments: { 'A Six': 'Bon travail régulier. Il doit participer davantage.' } });
});

test('enseignement scientifique de 1re : aussi chez le professeur de physique-chimie (pas de créneau propre)', async () => {
  const { refineByTimetable, withScienceShare } = await import('../src/rules/teacherMatch.js');
  const slots = [
    { teacherId: 'PC', cls: '1re Générale', subject: 'Spécialité Physique-Chimie' }, { teacherId: 'PC', cls: 'Terminale Générale', subject: 'Enseignement scientifique', part: 'P-C' },
    { teacherId: 'SVT', cls: '1re Générale', subject: 'Enseignement scientifique', part: 'SVT' }, { teacherId: 'SVT', cls: 'Terminale Générale', subject: 'Enseignement scientifique', part: 'SVT' },
  ];
  const pc = refineByTimetable([{ subject: 'Enseignement scientifique', classes: ['Terminale Générale'] }], 'PC', slots);
  assert.deepEqual(pc.find((x) => /scientifique/.test(x.subject)).classes.sort(), ['1re Générale', 'Terminale Générale']);
  const pc2 = refineByTimetable([{ subject: 'Enseignement scientifique', classes: ['1re Générale', 'Terminale Générale'] }], 'PC', slots.filter((s) => s.teacherId !== 'PC' || !/physique/i.test(s.subject) || /scientifique/.test(s.subject)));
  assert.deepEqual(pc2.find((x) => /scientifique/.test(x.subject)).classes.sort(), ['1re Générale', 'Terminale Générale']); // classes de l'onglet 3 gardées
  assert.equal(withScienceShare([], 'SVT', slots).length, 0); // le professeur de SVT ne reçoit rien de plus
});

test('vœux de Terminale : 3 formations, 3 villes ou année sabbatique', async () => {
  const { stepErrors, wishesLabel } = await import('../src/rules/orientationSheet.js');
  assert.equal(stepErrors('intentions', { gapYear: true }).length, 1); // villes ou pays quand même
  assert.equal(stepErrors('intentions', { gapYear: true, cities: ['France', 'Maurice', 'Tana'] }).length, 0);
  assert.equal(stepErrors('intentions', { formations: [{}, {}, {}], cities: ['', '', ''] }).length, 2);
  const i = { formations: [{ name: 'Licence de droit', school: 'Université X' }, { name: 'BTS MCO' }, {}], cities: ['Paris', 'Lyon', ''] };
  assert.equal(stepErrors('intentions', i).length, 2);
  assert.equal(stepErrors('intentions', { formations: [{ name: 'a' }, { name: 'b' }, { name: 'c' }], cities: ['Paris', 'Lyon', 'Canada'] }).length, 0);
  assert.equal(wishesLabel(i), 'Licence de droit (Université X) · BTS MCO — Paris, Lyon');
  assert.equal(wishesLabel({ gapYear: true, cities: ['France'] }), 'Année sabbatique — France');
});

test('notes des élèves : devoirs, moyennes de l\'élève et de la classe, pas d\'appréciation', async () => {
  const { buildClassNotes, markText } = await import('../src/rules/studentNotes.js');
  const students = [{ cls: '6e', lastName: 'ALPHA', firstName: 'Ana' }, { cls: '6e', lastName: 'BETA', firstName: 'Bo' }];
  const roster = { names: { m: 'M. Maths' }, students, services: { m: [{ subject: 'Mathématiques', classes: ['6e'] }] } };
  const k = '6e|Mathématiques';
  const carnets = { m: { evaluations: { [k]: [{ id: 'e1', title: 'DS 1', date: '2026-10-01', scale: 20, coef: 1 }, { id: 'e2', title: 'Quiz', date: '2026-10-08', scale: 10, coef: 1 }] },
    grades: { [k]: { 'ALPHA Ana': { e1: '12', e2: 'ABS' }, 'BETA Bo': { e1: '16', e2: '8' } } }, comments: { [`${k}:ALPHA Ana`]: { text: 'Bien.', validated: true } } } };
  const out = buildClassNotes({ cls: '6e', students, roster, carnets });
  const ana = out['ALPHA Ana'];
  assert.equal(ana.subjects.length, 1);
  const m = ana.subjects[0];
  assert.equal(m.avg, 12); assert.equal(m.classAvg, 14);
  assert.deepEqual(m.evals.map((e) => [e.title, e.mark, e.classAvg]), [['DS 1', '12', 14], ['Quiz', 'ABS', 8]]);
  assert.equal(JSON.stringify(ana).includes('Bien.'), false);
  assert.equal(markText('12.5', 20), '12,5'); assert.equal(markText('', 20), null);
});

test('notes des élèves : seulement les matières validées, sans moyenne générale tant que tout n\'est pas ouvert', async () => {
  const { buildClassNotes } = await import('../src/rules/studentNotes.js');
  const students = [{ cls: '6e', lastName: 'ALPHA', firstName: 'Ana' }];
  const roster = { names: { m: 'M. Maths', f: 'Mme Fr' }, students, services: { m: [{ subject: 'Mathématiques', classes: ['6e'] }], f: [{ subject: 'Français', classes: ['6e'] }] } };
  const ev = (k) => ({ evaluations: { [k]: [{ id: 'e', title: 'DS', date: '2026-10-01', scale: 20, coef: 1 }] }, grades: { [k]: { 'ALPHA Ana': { e: '12' } } } });
  const carnets = { m: { ...ev('6e|Mathématiques'), validated: { '6e|Mathématiques': true } }, f: ev('6e|Français') };
  const part = buildClassNotes({ cls: '6e', students, roster, carnets, onlyValidated: true })['ALPHA Ana'];
  assert.deepEqual(part.subjects.map((x) => x.subject), ['Mathématiques']);
  assert.equal(part.general, null); assert.equal(part.partial, true);
  const all = buildClassNotes({ cls: '6e', students, roster, carnets })['ALPHA Ana'];
  assert.equal(all.subjects.length, 2); assert.equal(all.general, 12); assert.equal(all.partial, false);
});

test('Parcours d\'ouverture : pas noté (aucun devoir exigé, pas de compétence)', async () => {
  const { minEvaluationsFor } = await import('../src/rules/grading.js');
  const { gradebookTodo } = await import('../src/rules/teacherTodo.js');
  const sv = { id: 'x', cls: '1re G', subject: "Parcours d'ouverture", students: ['A B'] };
  assert.equal(minEvaluationsFor(sv, 4), 0);
  const todo = gradebookTodo([sv], { comments: { 'x:A B': { text: 'Bien.', validated: true } } }, (s) => minEvaluationsFor(s, 4));
  assert.equal(todo.length, 0);
});

test('2e trimestre : seuls les devoirs validés partent chez les élèves', async () => {
  const { buildClassNotes } = await import('../src/rules/studentNotes.js');
  const students = [{ cls: '6e', lastName: 'ALPHA', firstName: 'Ana' }];
  const roster = { names: { m: 'M. Maths', f: 'Mme Fr' }, students, services: { m: [{ subject: 'Mathématiques', classes: ['6e'] }], f: [{ subject: 'Français', classes: ['6e'] }] } };
  const k = '6e|Mathématiques';
  const carnets = { m: { evaluations: { [k]: [{ id: 'a', title: 'DS', date: '2026-12-01', scale: 20, coef: 1, lockedAt: '2026-12-02' }, { id: 'b', title: 'Quiz', date: '2026-12-05', scale: 20, coef: 1 }] }, grades: { [k]: { 'ALPHA Ana': { a: '14', b: '6' } } } },
    f: { evaluations: { '6e|Français': [{ id: 'c', title: 'Dictée', date: '2026-12-03', scale: 20, coef: 1 }] }, grades: { '6e|Français': { 'ALPHA Ana': { c: '10' } } } } };
  const ana = buildClassNotes({ cls: '6e', students, roster, carnets, lockedOnly: true })['ALPHA Ana'];
  assert.deepEqual(ana.subjects.map((x) => [x.subject, x.avg, x.evals.length]), [['Mathématiques', 14, 1]]);
});

test('envoi d\'une matière par son professeur : devoirs validés seulement, lecture côté élève', async () => {
  const { subjectNotes, liveNotesView } = await import('../src/online/autoNotes.js');
  const students = [{ cls: '6e', lastName: 'ALPHA', firstName: 'Ana' }];
  const roster = { names: { m: 'M. Maths', f: 'Mme Fr' }, students, services: { m: [{ subject: 'Mathématiques', classes: ['6e'] }], f: [{ subject: 'Français', classes: ['6e'] }] } };
  const k = '6e|Mathématiques';
  const carnet = { evaluations: { [k]: [{ id: 'a', title: 'DS', date: '2026-12-01', scale: 20, coef: 1, lockedAt: 'x' }, { id: 'b', title: 'Quiz', date: '2026-12-05', scale: 20, coef: 1 }] }, grades: { [k]: { 'ALPHA Ana': { a: '15', b: '5' } } } };
  const per = subjectNotes({ roster, accountId: 'm', carnet, service: { id: k, cls: '6e', subject: 'Mathématiques', students: ['ALPHA Ana'] }, termLabel: '2e trimestre' });
  assert.equal(per['ALPHA Ana'].avg, 15); assert.equal(per['ALPHA Ana'].evals.length, 1);
  const view = liveNotesView({ term: '2e trimestre', bySubject: { 'Mathématiques|m': per['ALPHA Ana'] } });
  assert.equal(view.subjects.length, 1); assert.equal(view.general, null);
  assert.equal(liveNotesView({ term: 't', bySubject: {} }), null);
});

test('projection au bac : notes en classe rangées sous les épreuves, résumé pour l\'élève', async () => {
  const { classMarksFor, bacSummary } = await import('../src/rules/mockExam.js');
  const avgs = [{ label: 'Philosophie', avg: 11 }, { label: 'Mathématiques', avg: 14 }, { label: 'SVT', avg: 12 }, { label: 'Anglais', avg: 15 }, { label: 'Parcours d\'ouverture', avg: null }];
  const m = classMarksFor('BAC_G', avgs, ['SVT', 'MATHS']);
  assert.deepEqual([m.PHI, m.SPE1, m.SPE2, m.LVA, m.GO], [11, 12, 14, 15, undefined]);
  const stmg = classMarksFor('BAC_STMG', [{ label: 'Management', avg: 13 }, { label: 'Droit et économie', avg: 9 }, { label: 'Mathématiques', avg: 10 }]);
  assert.deepEqual([stmg.MSGN, stmg.DE, stmg.MA], [13, 9, 10]);
  const s = bacSummary('BAC_G', { official: { FR_E: 10, FR_O: 12 }, blanc: { PHI: 8 }, classMarks: m });
  assert.equal(s.blancAverage, 8); assert.ok(s.classAverage > 12); assert.equal(s.acquiredAverage, 11);
  assert.ok(s.parts.find((p) => p.label === 'Philosophie').classe === 11);
});

test('deux professeurs : les compétences alternent (le bulletin en garde 6, de chacun)', async () => {
  const { combineTeachers } = await import('../src/rules/bulletin.js');
  const c = combineTeachers([{ teacher: 'A', average: 12, competencies: ['a1', 'a2', 'a3', 'a4', 'a5'] }, { teacher: 'B', average: 14, competencies: ['b1', 'b2', 'b3', 'a1'] }]);
  assert.deepEqual(c.competencies.slice(0, 6), ['a1', 'b1', 'a2', 'b2', 'a3', 'b3']);
});

test('agenda : heure réservée au personnel (conseils de classe)', async () => {
  const { CONSEILS_T1 } = await import('../src/data/events.js');
  const staff = agendaItems({ events: CONSEILS_T1, staff: true }).find((i) => i.id === 'e-cc26-t1-1');
  assert.equal(staff.start, '12:15'); assert.equal(staff.allDay, false);
  const pupil = agendaItems({ events: CONSEILS_T1, cls: '5e' }).find((i) => i.id === 'e-cc26-t1-1');
  assert.equal(pupil.allDay, true); assert.equal(pupil.start, undefined);
  assert.ok(!agendaItems({ events: CONSEILS_T1, cls: '5e' }).some((i) => i.id === 'e-cc26-t1-3'));
});

test('retard : cours et minutes d\'après l\'emploi du temps', async () => {
  const { slotAt, lateMinutesAt } = await import('../src/rules/studentLife.js');
  const tt = [{ cls: '5e', weekday: 4, start: '07:00', end: '08:00', subject: 'Maths' }];
  assert.equal(slotAt(tt, '5e', '2026-12-10', '07:12').subject, 'Maths');
  assert.equal(lateMinutesAt(tt, '5e', '2026-12-10', '07:12'), 12);
  assert.equal(lateMinutesAt(tt, '5e', '2026-12-10', '09:00'), null);
});

test('spécialité en Terminale STMG : liste des classes et notes réunies sous la matière', async () => {
  const { normalizeRosterSubjects, fixSpecialtyKeys } = await import('../src/rules/carnetSpecialty.js');
  const r = normalizeRosterSubjects({ services: { p: [{ subject: 'Spécialité Mathématiques', classes: ['Terminale STMG', 'Terminale Générale'] }, { subject: 'Mathématiques', classes: ['Terminale STMG'] }] } });
  assert.deepEqual(r.services.p.map((s) => [s.subject, s.classes]), [['Mathématiques', ['Terminale STMG']], ['Spécialité Mathématiques', ['Terminale Générale']]]);
  const c = fixSpecialtyKeys({ evaluations: { 'Terminale STMG|Mathématiques': [{ id: 'a' }], 'Terminale STMG|Spécialité Mathématiques': [{ id: 'b' }] },
    grades: { 'Terminale STMG|Mathématiques': { X: { a: 12 } }, 'Terminale STMG|Spécialité Mathématiques': { X: { b: 9 } } } });
  assert.deepEqual(c.evaluations['Terminale STMG|Mathématiques'].map((e) => e.id), ['a', 'b']);
  assert.deepEqual(c.grades['Terminale STMG|Mathématiques'].X, { b: 9, a: 12 });
  assert.ok(!('Terminale STMG|Spécialité Mathématiques' in c.grades));
});

test('envoi automatique des classes : retraits repérés', async () => {
  const { rosterDiff } = await import('../src/rules/rosterCompute.js');
  const prev = { students: [{ cls: '5e', lastName: 'ANDRIA', firstName: 'Aina' }, { cls: '5e', lastName: 'BE', firstName: 'Mialy' }], services: { p: [{ subject: 'Maths', classes: ['5e', '4e'] }] }, names: { p: 'M. Andry' } };
  const next = { students: [prev.students[0]], services: { p: [{ subject: 'Maths', classes: ['5e'] }] }, names: { p: 'M. Andry' } };
  const d = rosterDiff(prev, next);
  assert.equal(d.same, false); assert.deepEqual(d.removedStudents, ['BE Mialy (5e)']); assert.deepEqual(d.removedClasses, ['M. Andry : Maths en 4e']);
  assert.equal(rosterDiff(prev, { ...prev, sentAt: 'x' }).same, true);
});

test('emploi du temps et fiches : pas de spécialité hors 1re et Terminale générales', async () => {
  const { normalizeFiches } = await import('../src/rules/carnetSpecialty.js');
  const f = normalizeFiches({ p: { services: [{ subject: 'Spécialité Physique-Chimie', classes: ['3e', 'Terminale Générale'], hours: '6' }, { subject: 'Physique-Chimie', classes: ['4e'] }] } });
  assert.deepEqual(f.p.services.map((s) => [s.subject, s.classes]), [['Physique-Chimie', ['3e', '4e']], ['Spécialité Physique-Chimie', ['Terminale Générale']]]);
});

test('un seul nom de matière selon la classe', async () => {
  const { subjectForClass } = await import('../src/rules/timetableImport.js');
  assert.equal(subjectForClass('Physique-chimie', '1re Générale'), 'Spécialité Physique-Chimie');
  assert.equal(subjectForClass('Spécialité Physique-Chimie', '3e'), 'Physique-Chimie');
  assert.equal(subjectForClass('PC', 'Terminale Générale'), 'Spécialité Physique-Chimie');
  assert.equal(subjectForClass('Mathématiques', '1re Générale'), 'Mathématiques');
  assert.equal(subjectForClass('Spécialité Mathématiques', 'Terminale STMG'), 'Mathématiques');
  assert.equal(subjectForClass('Enseignement scientifique', '1re Générale'), 'Enseignement scientifique');
});

test('Terminale STMG : « Droit » rejoint « Droit et économie »', async () => {
  const { subjectForClass } = await import('../src/rules/timetableImport.js');
  const { fixSpecialtyKeys } = await import('../src/rules/carnetSpecialty.js');
  assert.equal(subjectForClass('Droit', 'Terminale STMG'), 'Économie');
  assert.equal(subjectForClass('Eco-droit', 'Terminale STMG'), 'Économie');
  assert.equal(subjectForClass('Économie-droit', 'Terminale STMG'), 'Économie');
  assert.equal(subjectForClass('Droit / Économie', 'Tle STMG'), 'Économie');
  assert.equal(subjectForClass('Économie', '1re STMG'), 'Économie');
  assert.equal(subjectForClass('Droit', '1re STMG'), 'Droit');
  const c = fixSpecialtyKeys({ evaluations: { 'Terminale STMG|Droit': [{ id: 'd1' }], 'Terminale STMG|Économie': [{ id: 'e1', part: 'ECO' }] } });
  assert.deepEqual(c.evaluations['Terminale STMG|Économie'], [{ id: 'e1', part: 'ECO' }, { id: 'd1', part: 'DROIT' }]);
});

test('Abréviations droit / économie : séparées en 1re STMG, réunies en Terminale STMG', async () => {
  const { shortLabel } = await import('../src/rules/onlineCouncil.js');
  assert.equal(shortLabel('Droit', '1re STMG'), 'DRT');
  assert.equal(shortLabel('Économie', '1re STMG'), 'ECO');
  assert.equal(shortLabel('Économie', 'Terminale STMG'), 'DRT - ECO');
  assert.equal(shortLabel('Droit et économie', 'Terminale STMG'), 'DRT - ECO');
});

test('constat (retard sans carnet, absence sans billet) : non justifié tout de suite ; carnet oublié deux fois le même jour = un seul oubli', () => {
  assert.equal(justification({ source: 'CONSTAT', kind: 'ABSENCE', date: '2026-12-14', slot: 'Journée' }, '2026-12-14T08:00').status, 'NON_JUSTIFIEE');
  assert.equal(justification({ source: 'BILLET', kind: 'ABSENCE', date: '2026-12-14', slot: 'Journée', justified: true }, '2026-12-20T08:00').status, 'JUSTIFIEE');
  const f = (id, date) => ({ id, student: 'ELEVE Test', date, kind: 'Carnet de liaison', by: 'X' });
  const p = passport('ELEVE Test', { forgets: [f('a', '2026-12-11'), f('b', '2026-12-11')], colles: [] }, { today: '2026-12-14' });
  assert.equal(p.toGive.length, 1);
  assert.equal(p.carnets, 1);
});

import { inBulletinOrder } from '../src/rules/studentNotes.js';
test('notes des élèves : même ordre que le bulletin', () => {
  const s = (subject) => ({ subject });
  assert.deepEqual(inBulletinOrder([s('Mathématiques'), s('Anglais'), s('Français'), s('EPS')]).map((x) => x.subject), ['Français', 'Anglais', 'Mathématiques', 'EPS']);
  // un ancien ordre enregistré ne change plus rien : toujours l'ordre de l'école
  assert.deepEqual(inBulletinOrder([s('Mathématiques'), s('Français')], ['Mathématiques', 'Français']).map((x) => x.subject), ['Français', 'Mathématiques']);
});

import { epsCompetenciesFor } from '../src/rules/epsCompetencies.js';
test('EPS : une compétence par domaine noté, au niveau de la classe', () => {
  const ev = (title) => ({ title });
  const ids = (r) => r.groups.map((g) => g.id);
  assert.deepEqual(ids(epsCompetenciesFor([ev('Vitesse 50 m'), ev('Endurance')], '4e')), ['PERF']);
  assert.deepEqual(ids(epsCompetenciesFor([ev('Endurance'), ev('Basket — match')], '6e')), ['PERF', 'AFFR']);
  assert.match(epsCompetenciesFor([ev('Endurance')], '6e').groups[0].items[0], /^Courir, sauter, lancer/);
  assert.match(epsCompetenciesFor([ev('Musculation')], '1re STMG').groups[0].items[0], /entretien de soi/);
  assert.match(epsCompetenciesFor([ev('Badminton')], 'Tle G').groups[0].items[0], /basculer le rapport de force/);
  assert.equal(epsCompetenciesFor([ev('Vitesse')], '2de').roles, null);
  assert.equal(epsCompetenciesFor([ev('DS n°1')], '3e').groups.length, 0);
  assert.deepEqual(ids(epsCompetenciesFor([ev('Crisscross'), ev('Basket')], '6e')), ['PERF', 'AFFR']);
  assert.deepEqual(ids(epsCompetenciesFor([ev('Cross')], '5e')), ['PERF']);
  assert.deepEqual(ids(epsCompetenciesFor([ev('Crossfit')], '1re G')), ['SANTE']);
});

test('appréciation générale : la CPE tape et envoie, seule la Direction valide', () => {
  const e = submit(saveText({}, 'Trimestre sérieux, continuez ainsi.', 'VIE_SCOLAIRE'), 'VIE_SCOLAIRE');
  assert.equal(e.status, 'A_VALIDER');
  assert.equal(e.by, 'VIE_SCOLAIRE');
  assert.throws(() => validate(e, 'VIE_SCOLAIRE'));
  assert.equal(validate(e, 'DIRECTION').status, 'VALIDEE');
});

test('appréciations générales corrigées par fichier : remplacées et validées directement', async () => {
  const { gaSheetRows, gaCorrections, GA_HEAD } = await import('../src/rules/generalAppreciation.js');
  const ga = { 'conseil:6e|A B': { text: 'Bon trimestre', status: 'A_VALIDER', by: 'VIE_SCOLAIRE' }, 'conseil:6e|C D': { text: 'Ok.', status: 'VALIDEE' } };
  const sheet = gaSheetRows([{ key: 'conseil:6e|A B', cls: '6e', student: 'A B' }], ga);
  assert.equal(sheet[1][4], 'Bon trimestre');
  const row = (k, t) => ({ [GA_HEAD[0]]: k, [GA_HEAD[4]]: t });
  const out = gaCorrections([row('conseil:6e|A B', 'Bon trimestre.'), row('conseil:6e|C D', 'Ok.'), row('conseil:6e|E F', ''), row('conseil:resume|6e', 'x')], ga);
  assert.equal(out.length, 1);
  assert.equal(out[0].entry.text, 'Bon trimestre.'); assert.equal(out[0].entry.status, 'VALIDEE'); assert.equal(out[0].student, 'A B');
});

test('parents prévenus automatiquement à 8 h, 14 h et 17 h, seulement pour ce qui a été saisi avant', async () => {
  const { lastNotice, nextNotice, applyNotices } = await import('../src/rules/parentNotice.js');
  const t = (s) => new Date(`2026-12-14T${s}:00`);
  assert.equal(lastNotice(t('10:30')).getHours(), 8); assert.equal(nextNotice(t('10:30')).getHours(), 14);
  assert.equal(lastNotice(t('07:00')).getDate(), 13); assert.equal(nextNotice(t('18:00')).getDate(), 15);
  const rows = [
    { id: 'a', notified: false, at: t('07:20').toISOString() },
    { id: 'b', notified: false, at: t('09:10').toISOString() },
    { id: 'c', notified: true, at: t('07:10').toISOString() },
    { id: 'd', notified: false, date: '2026-12-11' },
  ];
  assert.equal(applyNotices(rows, t('07:59')).filter((r) => r.autoNotified).map((r) => r.id).join(), 'd');
  const out = applyNotices(rows, t('10:00'));
  assert.equal(out.filter((r) => r.autoNotified).map((r) => r.id).join(), 'a,d');
  assert.equal(applyNotices(out, t('11:00')), null);
  assert.equal(applyNotices(out, t('14:05')).filter((r) => r.autoNotified).length, 3);
});

test('punitions et colles : visibles par la famille au premier envoi (8 h, 14 h, 17 h) après la saisie', async () => {
  const { lifeOf } = await import('../src/rules/studentLife.js');
  const t = (x) => new Date(`2026-12-14T${x}:00`);
  const data = {
    attendance: [{ student: 'A', date: '2026-12-14', kind: 'ABSENCE', notified: false }, { student: 'A', date: '2026-12-13', kind: 'ABSENCE', notified: true }],
    sanctions: [{ student: 'A', date: '2026-12-14', measure: 'X', at: t('09:30').toISOString() }, { student: 'A', date: '2026-12-01', measure: 'X' }],
    passport: { colles: [{ student: 'A', id: 'c', at: t('09:30').toISOString(), when: '2026-12-16T13:00' }] },
  };
  const at10 = lifeOf('A', data, t('10:00'));
  assert.equal(at10.absences.length, 1); assert.equal(at10.mesures.length, 1); assert.equal(at10.colles.length, 0);
  const at14 = lifeOf('A', data, t('14:01'));
  assert.equal(at14.mesures.length, 2); assert.equal(at14.colles.length, 1);
});

test('vie scolaire de l\'élève : lignes courtes et filtre par trimestre', async () => {
  const { lifeLine, lifeInTerm } = await import('../src/rules/studentLife.js');
  const { termOfDate } = await import('../src/rules/terms.js');
  const short = (x) => (x.startsWith('Management') ? 'MSGN' : x === 'Mathématiques' ? 'Maths' : x);
  assert.deepEqual(lifeLine('Matin · Mathématiques 9h45–10h45, Management, sciences de gestion et numérique 10h45–11h45', { short }), { when: 'Matin', courses: ['Maths', 'MSGN'] });
  assert.deepEqual(lifeLine('Management, sciences de gestion et numérique 7h30–9h30, Économie 9h45–11h45', { short, late: true }), { when: '', courses: ['MSGN'] });
  assert.deepEqual(lifeLine('07h35 (+5 min) · Management, sciences de gestion et numérique', { short, late: true }), { when: '07h35 (+5 min)', courses: ['MSGN'] });
  const life = { absences: [{ date: '2026-12-09' }, { date: '2026-09-10' }], retards: [], oublis: [], mesures: [], colles: [{ when: '2026-12-16T13:00' }], objets: [] };
  const t2 = lifeInTerm(life, 'T2', termOfDate);
  assert.equal(t2.absences.length, 1); assert.equal(t2.colles.length, 1);
  assert.equal(lifeInTerm(life, 'ALL', termOfDate).absences.length, 2);
});

test('effacement des données de l\'appareil : seulement le site choisi', async () => {
  const { wipeLocalData } = await import('../src/privacy.js');
  const data = { 'ent-absences-eleves-v1': '1', 'TANA:ent-absences-eleves-v1': '2', 'ent-k-tarifs': '3' };
  const storage = { get length() { return Object.keys(data).length; }, key: (i) => Object.keys(data)[i], removeItem: (k) => { delete data[k]; } };
  wipeLocalData(storage);
  assert.deepEqual(Object.keys(data).sort(), ['TANA:ent-absences-eleves-v1', 'ent-k-tarifs']);
});

test('appareil sur Tana : aucune écriture dans les documents de Tamatave', async () => {
  const { guardTana } = await import('../src/online/client.js');
  const sent = [];
  const chain = (op) => { const c = { eq: (a, b) => { op.push([a, b]); return c; }, select: () => c, then: (ok) => Promise.resolve({ data: 'ok', error: null }).then(ok) }; return c; };
  const fakeClient = () => ({ from: (t) => ({
    upsert: (r) => { sent.push(['upsert', r.key]); return chain([]); }, insert: (r) => { sent.push(['insert', r.key]); return chain([]); },
    update: () => { const op = []; sent.push(['update', op]); return chain(op); }, select: () => 'lecture', delete: () => chain([]) }) });
  const tana = guardTana(fakeClient(), () => 'TANA');
  assert.ok((await tana.from('ent_doc').upsert({ key: 'roster' })).error);
  assert.ok((await tana.from('ent_doc').update({}).eq('key', 'eleve:1').select('key')).error);
  assert.equal((await tana.from('ent_doc').insert({ key: 'partage:TANA:caisse' }).select('key')).error, null);
  assert.equal((await tana.from('ent_doc').update({}).eq('key', 'partage:TANA:x').eq('updated_at', 1)).error, null);
  assert.equal(tana.from('ent_doc').select(), 'lecture');
  assert.deepEqual(sent.map((x) => x[0]), ['insert', 'update']);
  const tmv = guardTana(fakeClient(), () => 'TMV');
  assert.equal((await tmv.from('ent_doc').upsert({ key: 'roster' })).error, null);
});

test('import sans matricule : matricule ajouté par classe, dans l\'ordre du fichier, sans toucher aux existants', async () => {
  const { fillMatricules } = await import('../src/rules/enrollment.js');
  const { students, added } = fillMatricules([
    { cls: '6e', lastName: 'B', firstName: 'x', number: '' }, { cls: '6e', lastName: 'A', firstName: 'y', number: '' },
    { cls: '6e', lastName: 'C', firstName: 'z', number: '6E-001' }, { cls: '2de', lastName: 'D', firstName: 'w', number: '' }, { cls: '5e', lastName: 'E', firstName: 'v', number: 'TNR26-001' }], null, { site: 'TANA', on: '2026-12-14' });
  assert.equal(added, 3);
  students.pop();
  assert.deepEqual(students.map((s) => s.number), ['TNR26-002', 'TNR26-003', '6E-001', 'TNR26-004']);
});

test('matricules ajoutés : ordre du fichier même si d\'autres élèves sont déjà dans l\'ENT', async () => {
  const { fillMatricules } = await import('../src/rules/enrollment.js');
  const old = { cls: '6e', lastName: 'Z', firstName: 'ancien', number: '' };
  const a = { cls: '6e', lastName: 'A', firstName: 'a', number: '' }; const b = { cls: '6e', lastName: 'B', firstName: 'b', number: '' };
  const order = new Map([[b, 0], [a, 1]]);
  const { students } = fillMatricules([old, a, b], (s) => order.get(s), { site: 'TANA', on: '2026-12-14' });
  assert.deepEqual(students.map((s) => s.number), ['TNR26-003', 'TNR26-002', 'TNR26-001']);
});

test('date de publication : bornée à la fin de saisie du trimestre, avertissement au-delà de 15 jours', async () => {
  const { publishCheck } = await import('../src/rules/grading.js');
  const close = () => '2026-12-07';
  assert.match(publishCheck({ date: '2026-11-20', publishOn: '2027-01-28' }, close).error, /07\/12\/2026/);
  assert.match(publishCheck({ date: '2026-11-20', publishOn: '2026-11-19' }, close).error, /précéder/);
  assert.equal(publishCheck({ date: '2026-11-20', publishOn: '2026-11-28' }, close).warning, '');
  assert.match(publishCheck({ date: '2026-11-01', publishOn: '2026-12-05' }, close).warning, /34 jours/);
});

test('réimport des élèves : une case vide du fichier n\'efface rien, sans matricule chacun reste distinct', async () => {
  const { mergeStudents } = await import('../src/rules/studentMerge.js');
  const prev = [{ lastName: 'A', firstName: 'a', birthDate: '2014-01-01', number: 'TMV26-001', enteredOn: '2026-09-01', phones: ['034'] }];
  const out = mergeStudents(prev, [{ lastName: 'A', firstName: 'a', birthDate: '2014-01-01', number: '', enteredOn: '', phones: [], cls: '5e' },
    { lastName: 'B', firstName: 'b', birthDate: '2014-02-02', number: '' }, { lastName: 'C', firstName: 'c', birthDate: '2014-03-03', number: '' }]);
  assert.equal(out.length, 3);
  assert.deepEqual([out[0].number, out[0].enteredOn, out[0].phones[0], out[0].cls], ['TMV26-001', '2026-09-01', '034', '5e']);
});

test('colle déjà faite : date un mercredi (13 h) ou un samedi (8 h) seulement', async () => {
  const { pastColleWhen } = await import('../src/rules/discipline.js');
  assert.equal(pastColleWhen('2026-12-09'), '2026-12-09T13:00');
  assert.equal(pastColleWhen('2026-12-12'), '2026-12-12T08:00');
  assert.equal(pastColleWhen('2026-12-10'), null);
});

test('colle déjà faite : heure de début et durée dans le créneau', async () => {
  const { pastColleWhen, colleStartHours } = await import('../src/rules/discipline.js');
  assert.equal(pastColleWhen('2026-12-09', 15), '2026-12-09T15:00');
  assert.equal(pastColleWhen('2026-12-09', 17), null);
  assert.deepEqual(colleStartHours('2026-12-09', 1), [13, 14, 15, 16]);
  assert.deepEqual(colleStartHours('2026-12-09', 2), [13, 14, 15]);
  assert.deepEqual(colleStartHours('2026-12-12', 2), [8, 9, 10]);
  assert.deepEqual(colleStartHours('2026-12-10', 1), []);
});

test('dernière connexion : date et heure', async () => {
  const { lastSeen } = await import('../src/rules/logins.js');
  assert.equal(lastSeen(null), 'jamais connecté·e');
  assert.match(lastSeen('2026-12-15T05:42:00Z'), /^dernière connexion le \d{2}\/12\/2026 à \d{2}h42$/);
});

test('justification : 24 h en jours de classe (week-ends et vacances sautés)', async () => {
  const { justifyDeadline } = await import('../src/rules/attendance.js');
  const settings = { calendar: [{ start: '2026-12-19', end: '2027-01-03', label: 'Vacances', kind: 'VACANCES' }] };
  assert.equal(justifyDeadline({ date: '2026-12-08', slot: '09h00–10h00' }, settings), '2026-12-09T09:00'); // mardi → mercredi
  assert.equal(justifyDeadline({ date: '2026-12-11', slot: '14h00–15h00' }, settings), '2026-12-14T14:00'); // vendredi → lundi
  assert.equal(justifyDeadline({ date: '2026-12-18' }, settings), '2027-01-04T07:00'); // veille des vacances → rentrée
});

test('conseil : mention suggérée selon chaque matière, les avis et les progrès, pas la seule moyenne', async () => {
  const { councilSuggestion } = await import('../src/rules/grading.js');
  const subj = (...avgs) => avgs.map((avg, i) => ({ label: `Matière ${i + 1}`, avg }));
  assert.equal(councilSuggestion({ general: 16.5, subjects: subj(17, 15, 13) }).id, 'FELICITATIONS');
  // 16 de moyenne mais 11 dans une matière : compliments, pas félicitations
  assert.equal(councilSuggestion({ general: 16.2, subjects: subj(19, 18, 11) }).id, 'COMPLIMENTS');
  // la règle essentielle : 15 de moyenne avec 5 dans une matière, pas de compliments
  const s = councilSuggestion({ general: 15, subjects: subj(18, 17, 5) });
  assert.equal(s.id, '');
  assert.match(s.why, /pas de compliments : 5,00 en Matière 3/);
  // bavardages signalés : pas de félicitations, compliments seulement si travail régulier
  assert.equal(councilSuggestion({ general: 16.5, subjects: subj(17, 16), flags: [{ flag: 'BAVARD' }] }).id, 'COMPLIMENTS');
  assert.equal(councilSuggestion({ general: 14.5, subjects: subj(15, 14), flags: [{ flag: 'MANQUE_TRAVAIL' }] }).id, '');
  // encouragements : efforts ou progrès, même avec des résultats fragiles ; jamais pour la seule moyenne
  assert.equal(councilSuggestion({ general: 12.5, subjects: subj(13, 12) }).id, '');
  assert.equal(councilSuggestion({ general: 9.5, subjects: subj(9, 10), flags: [{ flag: 'ENCOURAGEMENTS' }] }).id, 'ENCOURAGEMENTS');
  assert.equal(councilSuggestion({ general: 10.5, subjects: subj(10, 11), prevGeneral: 9 }).id, 'ENCOURAGEMENTS');
});

test('bulletin : la correction de la Direction reste prise malgré un espace de plus dans le texte du professeur', async () => {
  const { finalText, finalComps } = await import('../src/rules/onlineBulletins.js');
  assert.equal(finalText('Bon trimestre. ', { original: 'Bon trimestre.', text: 'Très bon trimestre.' }), 'Très bon trimestre.');
  assert.equal(finalText('Bon  trimestre.\n', { original: 'Bon trimestre.', text: 'Corrigé.' }), 'Corrigé.');
  assert.equal(finalText('Autre texte.', { original: 'Bon trimestre.', text: 'Corrigé.' }), 'Corrigé.'); // la relecture prime toujours
  assert.deepEqual(finalComps(['Courir ', 'Nager'], { original: ['Courir', 'Nager'], text: ['Courir vite'] }), ['Courir vite']);
});

test('relevé du 1er trimestre : chaque retard compte, même marqué « Non » dans la colonne du bulletin', async () => {
  const { releveTotals } = await import('../src/rules/absenceReleve.js');
  const head = ['Date', 'Jusqu\'au', 'Élève', 'Classe', 'Type', 'Demi-journée', 'Justifiée', 'Source', '', 'Remarque', '', 'Compte', 'Demi-journées'];
  const row = (date, type, source, count) => [date, '', 'TEST Élève', '2nde', type, '', '', source, '', '', '', count, ''];
  const { totals } = releveTotals([head,
    row('01/10/2026', 'Retard', 'Ticket BVS', 'Non'), row('02/10/2026', 'retard 15 min', 'Ticket BVS', ''),
    row('03/10/2026', 'Retard', 'Cahier de textes', ''), row('03/10/2026', 'Retard', 'Ticket BVS', 'Oui'), // même jour : un seul retard
    row('05/10/2026', 'Absence', 'Ticket BVS', 'Non')]);
  assert.deepEqual(totals['TEST Élève'], { justified: 0, unjustified: 0, late: 3 });
});

test('nom et prénom : écriture automatique, même élève malgré une majuscule', async () => {
  const { formatFirstName, formatLastName, foldName } = await import('../src/rules/names.js');
  assert.equal(formatFirstName('test eleve'), 'Test Eleve');
  assert.equal(formatFirstName('TEST  ÉLÈVE'), 'Test Élève');
  assert.equal(formatFirstName('jean-marc o’neil'), 'Jean-Marc O’Neil');
  assert.equal(formatFirstName('McTest'), 'McTest');
  assert.equal(formatLastName(' dupont  test '), 'DUPONT TEST');
  assert.equal(foldName('TEST Élève kevin'), foldName('TEST Eleve  Kevin'));
  const { computeRoster, rosterDiff } = await import('../src/rules/rosterCompute.js');
  const prev = { students: [{ cls: '2de', lastName: 'TEST', firstName: 'Un deux' }], services: {} };
  const { roster } = computeRoster({ students: [{ id: 'a', cls: '2de', lastName: 'TEST', firstName: 'Un Deux' }], prev });
  assert.equal(roster.students[0].firstName, 'Un deux'); // l'écriture des professeurs est gardée
  assert.deepEqual(rosterDiff(prev, roster).removedStudents, []);
  const { buildClassBulletins } = await import('../src/rules/onlineBulletins.js');
  const r = { students: [{ cls: '2de', lastName: 'TEST', firstName: 'Un deux' }], services: { t: [{ subject: 'Mathématiques', classes: ['2de'] }] }, names: { t: 'Prof' } };
  const carnets = { t: { evaluations: { '2de|Mathématiques': [{ id: 'e', scale: 20, coef: 1 }] }, grades: { '2de|Mathématiques': { 'TEST Un deux': { e: '14' } } } } };
  const [b] = buildClassBulletins({ cls: '2de', students: [{ cls: '2de', lastName: 'test', firstName: 'un Deux' }], roster: r, carnets });
  assert.equal(b.displayName, 'TEST Un Deux');
  assert.equal(b.rows[0]?.avg, 14);
});

test('trimestre en cours : bascule 4 jours après le début du conseil ; clés du 1er trimestre inchangées', async () => {
  const { currentTermAt } = await import('../src/rules/terms.js');
  assert.equal(currentTermAt('2026-12-10').id, 'T1');
  assert.equal(currentTermAt('2026-12-16').id, 'T2');
  assert.equal(currentTermAt('2027-03-25').id, 'T2'); // fermeture et conseil du 2e trimestre
  assert.equal(currentTermAt('2027-04-05').id, 'T3');
  assert.equal(currentTermAt('2027-07-10').id, 'T3');
  const { councilKey, councilSummaryKey } = await import('../src/rules/onlineCouncil.js');
  assert.equal(councilKey('3e', 'TEST Un', 'T1'), 'conseil:3e|TEST Un');
  assert.equal(councilKey('3e', 'TEST Un', 'T2'), 'conseil:T2:3e|TEST Un');
  assert.equal(councilSummaryKey('3e', 'T3'), 'conseil:T3:resume|3e');
  const { termDocKey } = await import('../src/termState.js');
  assert.equal(termDocKey('corrections', 'T1'), 'corrections');
  assert.equal(termDocKey('corrections', 'T2'), 'corrections:T2');
});

test('à faire du trimestre : un devoir par mois, liste complète le dernier mois seulement', async () => {
  const { termTodo, fullListFrom } = await import('../src/rules/teacherTodo.js');
  const term = { start: '2026-11-28', stop: '2027-03-19' };
  const sv = [{ id: '3e|Maths', cls: '3e', subject: 'Mathématiques', students: ['TEST Un'] }];
  const none = { evaluations: { '3e|Maths': [] } };
  const min = () => 4;
  assert.equal(fullListFrom(term), '2027-02-17');
  assert.equal(termTodo(sv, none, min, { term, today: '2026-11-20' }).phase, 'AVANT');
  assert.deepEqual(termTodo(sv, none, min, { term, today: '2026-11-29' }).rows, []); // mois de rentrée tardive
  assert.deepEqual(termTodo(sv, none, min, { term, today: '2026-12-16' }).rows, []); // avant le 20
  const dec = termTodo(sv, none, min, { term, today: '2026-12-21' });
  assert.equal(dec.month, 'décembre'); assert.equal(dec.rows.length, 1); assert.ok(dec.rows[0].noEvalThisMonth);
  const withDs = { evaluations: { '3e|Maths': [{ id: 'e', date: '2026-12-10', scale: 20, coef: 1 }] } };
  assert.deepEqual(termTodo(sv, withDs, min, { term, today: '2026-12-21' }).rows, []);
  const end = termTodo(sv, withDs, min, { term, today: '2027-02-20' });
  assert.equal(end.phase, 'FIN'); assert.equal(end.rows[0].missingEvals, 3);
});

test('Tana : Droit et Économie restent deux matières en Terminale STMG, les devoirs de Droit rangés sous Économie y retournent', async () => {
  const { fixSpecialtyKeys } = await import('../src/rules/carnetSpecialty.js');
  const { subjectForClass } = await import('../src/rules/timetableImport.js');
  assert.equal(subjectForClass('Droit', 'Terminale STMG', 'TANA'), 'Droit');
  assert.equal(subjectForClass('Droit', 'Terminale STMG', 'TMV'), 'Économie');
  const k = 'Terminale STMG|Droit'; const e = 'Terminale STMG|Économie';
  const fresh = { evaluations: { [k]: [{ id: 'd1', date: '2026-12-04', title: '1' }] }, grades: { [k]: { X: { d1: 14 } } } };
  assert.equal(fixSpecialtyKeys(fresh, 'TANA'), fresh);
  assert.ok(fixSpecialtyKeys(fresh, 'TMV').evaluations[e]);
  const mixed = {
    evaluations: { [e]: [{ id: 'e1', date: '2026-12-04', title: '1' }, { id: 'd1', date: '2026-12-04', title: '1', part: 'DROIT' }, { id: 'd2', date: '2026-11-20', title: 'Contrôle', part: 'DROIT' }],
      [k]: [{ id: 'n1', date: '2026-12-04', title: '1' }] },
    grades: { [e]: { X: { e1: 11, d1: 14, d2: 9 } }, [k]: { X: { n1: 15 } } },
    myComps: { [e]: [{ t: 'Analyser une situation économique' }, { t: 'Qualifier juridiquement une situation' }], [k]: [{ t: 'Qualifier juridiquement une situation' }] },
  };
  const c = fixSpecialtyKeys(mixed, 'TANA');
  assert.deepEqual(c.evaluations[e].map((x) => x.id), ['e1']);
  assert.deepEqual(c.evaluations[k].map((x) => x.id), ['n1', 'd2']);
  assert.ok(!('part' in c.evaluations[k][1]));
  assert.deepEqual(c.grades[e].X, { e1: 11 });
  assert.deepEqual(c.grades[k].X, { n1: 15, d2: 9 });
  assert.deepEqual(c.myComps[e], [{ t: 'Analyser une situation économique' }]);
  assert.equal(fixSpecialtyKeys(c, 'TANA'), c);
});

test('hors comptes : jamais envoyé au secrétariat de Tamatave ; gardé pour la Direction et l\'Économe de Tana', async () => {
  const { hiddenFor, groupOf } = await import('../src/online/shared.js');
  assert.equal(groupOf('ent-s-hors-comptes'), 'gestion');
  assert.deepEqual(hiddenFor('BUREAU', 'TMV'), ['ent-s-hors-comptes']);
  assert.deepEqual(hiddenFor('BUREAU', 'TANA'), []); assert.deepEqual(hiddenFor('DIRECTION', 'TMV'), []);
});

test('données d\'exemple : aucune adresse e-mail personnelle possible (le dépôt est public)', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const dir = new URL('../src/data/', import.meta.url);
  for (const f of readdirSync(dir)) assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8').replace(/chateaube\w*@[a-z.]+/g, ''), /@(gmail|yahoo|hotmail|outlook|orange|moov)\./, f);
});
