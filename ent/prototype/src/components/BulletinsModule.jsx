import { fetchRoster } from '../online/roster.js';
import { termDocKey } from '../termState.js';
import { termGrades, subjectAverage } from '../termGrades.js';
import { absenceTotals } from '../rules/absenceCarry.js';
import { termAbsences } from '../absencesNow.js';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Card, StudentSelect } from './ui.jsx';
import { BulletinSheet } from './Bulletin.jsx';
import { TERM, EVALUATIONS, GRADES, CLASS_SUBJECTS, OTHER_AVERAGES, ABSENCES, TEACHER_COMPETENCIES } from '../data/grades.js';
import { CLASS_LIST } from '../data/people.js';
import { TLE_G_SUBJECTS, TLE_G_STUDENTS } from '../data/bulletins.js';
import { COMPETENCY_HISTORY } from '../data/competencyHistory.js';
import { studentAverage, generalAverage, classStats, COUNCIL_DECISIONS } from '../rules/grading.js';
import { onBulletin } from '../rules/generalAppreciation.js';
import { subjectsOf, subjectClassAverage, classLine, specialtyErrors, SPECIALTIES, orderSubjects, orderWithCustom, bulletinGaps, gapsMessage } from '../rules/bulletin.js';
import { loadImport, saveImport, currentStudents } from '../importStore.js';
import { demoAppreciation, accord } from '../rules/documents.js';
import { formatDateFr } from '../rules/calendar.js';
import { printOnly } from '../print.js';
import { loadTasks, saveTasks } from '../tasksStore.js';
import BulletinHandover from './BulletinHandover.jsx';
import { demoOr, realData } from '../demoData.js';
import { ONLINE } from '../online/client.js';
import { fetchDocs, fetchDoc } from '../online/docs.js';
import { councilKey } from '../rules/onlineCouncil.js';
import { buildClassBulletins } from '../rules/onlineBulletins.js';
import { readStored, writeStored } from '../persist.js';
import { teacherLabel } from './NotesReceived.jsx';
import { loadGA } from '../appreciationStore.js';
import { loadEngagements, loadCatalogue, loadValidation } from '../engagementsStore.js';
import { engagementLabels, attestationLabels } from '../rules/engagements.js';
import { termCarnets } from '../termView.js';
import TanaNotesImport from './TanaNotesImport.jsx';
import { activeSite } from '../site.js';


// Bulletins du trimestre (Direction, Bureau) : une page A4 par élève, selon la matrice de l'établissement.
// Chaque bulletin ne contient que les matières de l'élève (spécialités en Terminale générale).

const longDate = (iso) => (iso ? formatDateFr(iso).replace(/^\S+ /, '') : '');
const COMP_KEY = { EMC: 'Enseignement moral et civique', 'Histoire-Géographie': 'Histoire-géographie', 'Sc. de gestion et numérique': 'Sciences de gestion et numérique' };
// Compétences du trimestre : celles de l'enseignant (ici, le dernier trimestre de la base), 4 lignes au plus
const compsFor = (key, level) => (COMPETENCY_HISTORY[`${key}|${level}`]?.[0]?.items ?? []).slice(0, 4);

// Dates de naissance fictives (démonstration 1re STMG)
const demoBirth = (i) => `2009-${String((i % 12) + 1).padStart(2, '0')}-${String(((i * 7) % 27) + 1).padStart(2, '0')}`;

// Mise en page du bulletin (Direction) : marges identiques des quatre côtés (1,3 cm par défaut) et, en bas
// de chaque page imprimée, en bas à gauche, en gris discret, « CE BULLETIN DOIT ÊTRE CONSERVÉ. AUCUN DUPLICATA NE SERA DÉLIVRÉ. »
const MM = 3.7795; // pixels CSS par millimètre
const marginOf = (settings) => settings.bulletin?.marginMm ?? 13;
const pageW = (m) => Math.round((210 - 2 * m) * MM);
const pageH = (m) => Math.round((297 - 2 * m) * MM);
export const bulletinPage = (m) => `size: A4 portrait; margin: ${m}mm;
  @bottom-left { content: "CE BULLETIN DOIT ÊTRE CONSERVÉ. AUCUN DUPLICATA NE SERA DÉLIVRÉ."; font-family: Calibri, Carlito, sans-serif; font-size: 7pt; color: #a3a3a3; vertical-align: top; }`;

function buildPremiereSTMG(settings) {
  const excluded = settings.grading.excludedSubjects;
  const students = CLASS_LIST.map((name) => ({
    name,
    avgs: Object.fromEntries(CLASS_SUBJECTS.map((s) => [s.id, s.service ? subjectAverage(s.service, name) : OTHER_AVERAGES[name]?.[s.id]])),
  }));
  const generals = students.map((st) => generalAverage(CLASS_SUBJECTS.map((s) => ({ ...s, inAverage: !excluded.includes(s.id), avg: st.avgs[s.id] }))));
  const ga = loadGA();
  return students.map((st, i) => ({
    term: '1er Trimestre', year: '2026/2027', student: st.name, birthLine: `Né(e) le ${longDate(demoBirth(i))}`, classLine: classLine('1re STMG'),
    rows: CLASS_SUBJECTS.filter((s) => s.id !== 'VDC').map((s) => ({
      label: s.label, teacher: s.teacher, avg: st.avgs[s.id], classAvg: subjectClassAverage(s.id, students),
      competencies: s.service ? (TEACHER_COMPETENCIES[s.service] ?? []).slice(0, 4) : compsFor(COMP_KEY[s.label] ?? s.label, '1re STMG'),
      appreciation: demoAppreciation(st.avgs[s.id]),
    })),
    general: generals[i], classGeneral: classStats(generals).avg, ...absenceTotals(st.name, ABSENCES[st.name]),
    generalAppreciation: onBulletin(ga[st.name]), // seulement si validée par la Direction
  }));
}

function buildTerminaleG() {
  const generals = TLE_G_STUDENTS.map((st) => generalAverage(subjectsOf(st, TLE_G_SUBJECTS).map((s) => ({ ...s, inAverage: true, coef: 1, avg: st.avgs[s.id] }))));
  return TLE_G_STUDENTS.map((st, i) => ({
    term: '1er Trimestre', year: '2026/2027', student: st.name, sex: st.sex,
    birthLine: `${accord(st.sex, 'Né', 'Née')} le ${longDate(st.birthDate)}`,
    classLine: classLine('Terminale Générale', st.specialties),
    rows: subjectsOf(st, TLE_G_SUBJECTS).map((s) => ({
      label: s.label, teacher: s.teacher, avg: st.avgs[s.id], classAvg: subjectClassAverage(s.id, TLE_G_STUDENTS),
      competencies: compsFor(s.comp, 'Tle G'), appreciation: demoAppreciation(st.avgs[s.id]),
    })),
    general: generals[i], classGeneral: classStats(generals).avg, justified: st.justified, unjustified: st.unjustified, late: st.late,
  }));
}

// Élèves importés (année en cours, gardés dans ce navigateur) : fiches complétées si elles existent
const IMPORTED = 'Terminale Générale';
const importedTleG = () => {
  const imp = loadImport();
  return (imp?.profiles?.length ? imp.profiles : imp?.students ?? []).filter((s) => s.cls === 'Terminale Générale');
};
// Les notes viennent des carnets des enseignants : pas encore saisies pour les élèves importés
function buildImported() {
  return importedTleG().map((st) => ({
    term: '1er Trimestre', year: '2026/2027', student: `${st.lastName} ${st.firstName}`,
    birthLine: st.birthDate ? `${accord(st.sex, 'Né', 'Née')} le ${longDate(st.birthDate)}` : '',
    classLine: classLine('Terminale Générale', st.specialties ?? []),
    rows: subjectsOf(st, TLE_G_SUBJECTS).map((s) => ({ label: s.label, teacher: s.teacher, avg: null, classAvg: null, competencies: compsFor(s.comp, 'Tle G'), appreciation: '' })),
    general: null, classGeneral: null, ...absenceTotals(`${st.lastName} ${st.firstName}`),
  }));
}

/** Choix des spécialités des élèves importés (2 sur 3 en Terminale générale), enregistré dans ce navigateur. */
function SpecialtiesPanel({ onChange }) {
  const [list, setList] = useState(importedTleG);
  const persist = (next) => {
    setList(next);
    const imp = loadImport();
    const byId = Object.fromEntries(next.map((s) => [s.id, s.specialties]));
    const patch = (arr) => arr?.map((s) => (s.id in byId ? { ...s, specialties: byId[s.id] } : s));
    saveImport({ ...imp, students: patch(imp.students), ...(imp.profiles ? { profiles: patch(imp.profiles) } : {}) });
    onChange();
  };
  const toggle = (id, code) => persist(list.map((s) => {
    if (s.id !== id) return s;
    const cur = s.specialties ?? [];
    return { ...s, specialties: cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code] };
  }));
  const fillDefault = () => persist(list.map((s) => (s.specialties?.length ? s : { ...s, specialties: ['MATHS', 'SVT'] })));
  const incomplete = list.filter((s) => specialtyErrors('Terminale Générale', s.specialties ?? []).length).length;
  // tout est déjà rempli (Excel) : replié, on l'ouvre seulement pour corriger
  if (!incomplete) return (
    <details className="rounded-2xl bg-white p-4 shadow-soft">
      <summary className="cursor-pointer text-sm text-slate-600">Spécialités : toutes renseignées (reprises de l'Excel) — ouvrir pour corriger</summary>
      <ul className="mt-2 divide-y divide-slate-100">{list.map((s) => (
        <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm"><span>{s.lastName} {s.firstName}</span>
          <span className="flex gap-1.5">{Object.entries(SPECIALTIES).map(([code, label]) => { const on = (s.specialties ?? []).includes(code); return <button key={code} type="button" aria-pressed={on} title={label} onClick={() => toggle(s.id, code)} className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${on ? 'bg-navy-500 text-white ring-navy-500' : 'bg-white text-slate-600 ring-slate-300'}`}>{code === 'MATHS' ? 'Maths' : code}</button>; })}</span></li>
      ))}</ul>
    </details>
  );
  return (
    <Card title="Spécialités des élèves" subtitle="2 spécialités sur 3 par élève : seules celles-ci apparaissent sur son bulletin">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Button variant="secondary" className="!py-1 text-xs" onClick={fillDefault}>Mathématiques + SVT pour les élèves sans choix</Button>
        {incomplete ? <Badge tone="amber">{incomplete} élève{incomplete > 1 ? 's' : ''} à compléter</Badge> : <Badge tone="green">Tous les choix sont complets</Badge>}
      </div>
      <ul className="divide-y divide-slate-100">
        {list.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <span>{s.lastName} {s.firstName}</span>
            <span className="flex gap-1.5">
              {Object.entries(SPECIALTIES).map(([code, label]) => {
                const on = (s.specialties ?? []).includes(code);
                return <button key={code} type="button" aria-pressed={on} title={label} onClick={() => toggle(s.id, code)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${on ? 'bg-navy-500 text-white ring-navy-500' : 'bg-white text-slate-600 ring-slate-300'}`}>{code === 'MATHS' ? 'Maths' : code}</button>;
              })}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const DEMO_CLASSES = [['1re STMG', buildPremiereSTMG], ['Terminale Générale', buildTerminaleG]];
// avec les vraies données : seulement les classes réelles prêtes (jamais les classes d'exemple)
const classesNow = () => (importedTleG().length ? [[IMPORTED, buildImported], ...demoOr(DEMO_CLASSES, [])] : demoOr(DEMO_CLASSES, []));

// Mise en page fixée (marges et ordre des matières) : plus de réglage à l'écran, même chose à Tamatave et à Tana.

function BulletinsModuleInner({ settings, role, go, onChange, classes, councilGa }) {
  const [mode, setMode] = useState('print'); // impression ou remise en main propre
  const [readyAsked, setReadyAsked] = useState(false);
  const [CLASSES] = useState(() => classes ?? classesNow());
  const [cls, setCls] = useState(CLASSES[0][0]);
  const [version, setVersion] = useState(0); // spécialités modifiées
  const [orders, setOrders] = useState(() => readStored('ent-s-ordre-bulletin') ?? {}); // ordre des matières choisi, par classe
  const showGeneral = false; // moyenne générale : jamais sur le bulletin (seulement sur la grille du conseil)
  // appréciation générale : une seule saisie, au conseil de classe ; le bulletin reprend celle validée
  const [ga] = useState(loadGA);
  // en ligne : appréciations générales du conseil, enregistrées sur le serveur (conseil:<classe>|<élève>)
  const gaEntry = (name) => (councilGa ? councilGa[councilKey(cls, name)] : ga[name]);
  const generalOf = (name) => (gaEntry(name)?.status === 'VALIDEE' ? gaEntry(name).text ?? '' : '');
  // mention décidée au conseil (Félicitations, Encouragements, avertissement…) : jamais une simple proposition
  const mentionOf = (name) => COUNCIL_DECISIONS.find((d) => d.id && d.id === gaEntry(name)?.decision)?.label ?? '';
  // nombre de compétences affichées par matière sur le bulletin (réglage par classe ; 4 au départ en Terminale Générale)
  const [compMax, setCompMax] = useState(() => readStored('ent-s-comp-max') ?? {});
  const maxOf = (c) => (compMax[c] === undefined ? (/^terminale g/i.test(c) ? 4 : 0) : compMax[c]); // 0 = toutes
  const bulletins = useMemo(() => CLASSES.find(([c]) => c === cls)[1](settings).map((b) => ({ ...b, rows: orderWithCustom(b.rows, orders[cls]).map((r) => (maxOf(cls) && r.competencies ? { ...r, competencies: r.competencies.slice(0, maxOf(cls)) } : r)) })), [cls, settings, version, orders, compMax]);
  const margin = marginOf(settings);
  const [student, setStudent] = useState(bulletins[0].student);
  const current = bulletins.find((x) => x.student === student) ?? bulletins[0];
  const [duplex, setDuplex] = useState(true);
  const [pages, setPages] = useState({}); // élève → nombre de pages imprimées (mesuré)
  const measureRef = useRef(null);
  // engagements et attestations : saisis et validés chaque trimestre dans « Engagements et attestations »
  const [engagements] = useState(loadEngagements);
  const [custom] = useState(loadCatalogue);
  const validated = loadValidation()[TERM.id];
  // « Vie de classe » ne figure plus sur les bulletins (Tana et Tamatave), ni note ni appréciation
  const withVdc = (x) => x.rows.filter((r) => !/vie de classe/i.test(r.label));
  const enrich = (x) => ({ ...x, rows: withVdc(x), showGeneral, generalAppreciation: generalOf(x.student), mention: mentionOf(x.student), engagements: engagementLabels(engagements[x.student], x.sex, custom), attestations: attestationLabels(engagements[x.student], custom) });
  // Mesure de chaque bulletin à la taille d'impression : 1 page (recto) ou 2 (recto-verso), jamais plus
  useLayoutEffect(() => {
    const el = measureRef.current;
    if (!el) return;
    const out = {};
    el.querySelectorAll('[data-student]').forEach((n) => {
      // mise en page fixe : on compte seulement les pages (jamais de police réduite)
      const normal = Math.ceil(n.querySelector('.bulletin').offsetHeight / pageH(margin));
      out[n.dataset.student] = { normal, printed: normal };
    });
    setPages(out);
  }, [bulletins, showGeneral, ga, margin]);
  const pagesOf = (name) => pages[name]?.printed ?? 1;
  const tooLong = bulletins.filter((x) => pagesOf(x.student) > 2);
  const gaps = useMemo(() => bulletinGaps(bulletins), [bulletins]);
  // alerte avant d'imprimer ou d'enregistrer en PDF si une case est vide
  const printChecked = (selector, only, fileName) => {
    const g = only ? bulletinGaps(bulletins.filter((x) => x.student === only)) : gaps;
    if (g.length && !window.confirm(gapsMessage(g))) return;
    printOnly(selector, bulletinPage(margin), undefined, { footer: false, fileName });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-navy-500">{TERM.label} · Direction et secrétariat</p>
          <h1 className="text-2xl font-semibold text-navy-900">Bulletins</h1>
          <p className="text-sm text-slate-500">Une page A4 par élève, sur le modèle de l'établissement. Chaque bulletin ne garde que les matières de l'élève.</p>
        </div>
        {/* Impression : la Direction seule. Le secrétariat prépare et prévient la Direction (tâche). */}
        {role === 'DIRECTION' ? (
          <span className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => printChecked('.bulletin-one', current?.student, `Bulletin ${TERM.label} — ${cls} — ${current?.student ?? ''}`)}>Imprimer ce bulletin</Button>
            <Button onClick={() => printChecked('.bulletins-all', null, `Bulletins ${TERM.label} — ${cls} (${bulletins.length} élèves)`)}>Imprimer toute la classe ({bulletins.length})</Button>
          </span>
        ) : (
          <span className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            L'impression est faite par la Direction.
            <Button variant="secondary" disabled={readyAsked} onClick={() => { saveTasks([{ id: `t${Date.now()}`, title: `Imprimer les bulletins — ${cls} (${TERM.label})`, assignee: 'DIRECTION', priority: 'HAUTE', due: null, done: false, createdBy: role, createdAt: new Date().toISOString().slice(0, 16) }, ...loadTasks()]); setReadyAsked(true); }}>{readyAsked ? 'Direction prévenue ✓' : 'Prévenir la Direction : bulletins prêts'}</Button>
          </span>
        )}
      </div>
      <div className="flex gap-1 rounded-lg bg-slate-100 p-1" role="tablist">
        {[['print', 'Préparer et imprimer'], ['handover', 'Remise en main propre']].map(([id, label]) => (
          <button key={id} role="tab" aria-selected={mode === id} onClick={() => setMode(id)}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${mode === id ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}>{label}</button>
        ))}
      </div>
      {mode === 'handover' && (
        <>
          <label className="block w-60 text-xs font-medium text-slate-600">Classe
            <select value={cls} onChange={(e) => { setCls(e.target.value); setStudent(CLASSES.find(([c]) => c === e.target.value)[1](settings)[0].student); }} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
              {CLASSES.map(([c]) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <BulletinHandover cls={cls} students={bulletins.map((x) => x.student)} settings={settings} role={role} term={TERM.id} />
        </>
      )}
      {mode === 'print' && (<>
      <Card>
        <div className="grid gap-4 lg:grid-cols-[240px_1fr_auto] lg:items-end">
          <label className="text-xs font-medium text-slate-600">Classe
            <select value={cls} onChange={(e) => { setCls(e.target.value); setStudent(CLASSES.find(([c]) => c === e.target.value)[1](settings)[0].student); }} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
              {CLASSES.map(([c]) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <StudentSelect students={bulletins.map((x) => x.student)} value={current.student} onChange={setStudent} />
        </div>
        <div className={`mt-3 rounded-lg px-3 py-2 text-xs ${generalOf(current.student) ? 'bg-slate-50 text-slate-800' : 'bg-amber-50 text-amber-900'}`}>
          <strong>Appréciation générale (validée au conseil) :</strong> {generalOf(current.student) || 'pas encore validée au conseil de classe : le bulletin sortirait sans appréciation générale.'}
          {go && <button type="button" onClick={() => go('council')} className="ml-2 font-semibold underline">{generalOf(current.student) ? 'Corriger dans le conseil' : 'Ouvrir le conseil'}</button>}
        </div>
        {!classes && cls === IMPORTED && <p className="mt-2 text-xs text-slate-500">Élèves importés : moyennes et appréciations vides tant que les enseignants n'ont pas saisi leurs notes. La mise en page et les spécialités sont celles du vrai bulletin.</p>}
        <div className={`mt-3 rounded-lg px-3 py-2 text-xs ${validated ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'}`}>
          <strong>Engagements et attestations — {current.student} :</strong> {[...engagementLabels(engagements[current.student], current.sex, custom), ...attestationLabels(engagements[current.student], custom)].join(' · ') || 'aucun'}.
          {' '}{validated ? `Validés pour le ${TERM.label} le ${validated.at.split('-').reverse().join('/')}.` : `Pas encore validés pour le ${TERM.label} : à faire dans « Engagements et attestations ».`}
          {go && <button type="button" onClick={() => go('mandates')} className="ml-2 font-semibold underline">Ouvrir</button>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span>Ce bulletin : <strong>{pagesOf(current.student) === 1 ? '1 page (recto)' : `${pagesOf(current.student)} pages (recto-verso)`}</strong></span>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={duplex} onChange={(e) => setDuplex(e.target.checked)} />Imprimante en recto-verso (une page blanche après les bulletins d'une page, pour que chaque élève commence sur une nouvelle feuille)</label>
          {gaps.length > 0 && <details className="w-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900 ring-1 ring-red-200"><summary className="cursor-pointer font-semibold">{gaps.length} bulletin{gaps.length > 1 ? 's' : ''} avec des cases vides (cliquer pour voir lesquelles)</summary><ul className="mt-2 space-y-1">{gaps.map((g) => <li key={g.student}><b>{g.student}</b> : {g.missing.map((m) => `${m.label} (${m.what.join(', ')})`).join(' ; ')}</li>)}</ul></details>}
          {tooLong.length > 0 && <Badge tone="red">{tooLong.length} bulletin{tooLong.length > 1 ? 's' : ''} encore trop long{tooLong.length > 1 ? 's' : ''} : raccourcir compétences ou appréciations</Badge>}
        </div>
        <p className="mt-2 text-xs text-slate-500">Appréciations des matières : celles écrites par chaque enseignant dans son carnet{realData() ? '' : ' (ici, textes de démonstration)'}. Moyenne de classe d'une spécialité : calculée sur les seuls élèves qui la suivent.</p>
      </Card>
      <Card title="Ordre des matières sur le bulletin" subtitle={`Classe ${cls} : monter ou descendre une matière. Valable pour tous les élèves de la classe ; l'ordre est gardé sur cet ordinateur.`} fold={false}>
        {(() => {
          const labels = withVdc(current).map((r) => r.label);
          const save = (list) => { const next = { ...orders, [cls]: list }; if (!list) delete next[cls]; setOrders(next); writeStored('ent-s-ordre-bulletin', next); };
          const move = (i, d) => { const l = [...labels]; const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; save(l); };
          return (<>
            <ol className="space-y-1 text-sm">
              {labels.map((l, i) => (
                <li key={l} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5">
                  <span className="w-6 text-xs text-slate-500">{i + 1}</span><span className="flex-1">{l}</span>
                  <Button variant="secondary" className="!px-2 !py-0.5 text-xs" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Monter ${l}`}>▲</Button>
                  <Button variant="secondary" className="!px-2 !py-0.5 text-xs" disabled={i === labels.length - 1} onClick={() => move(i, 1)} aria-label={`Descendre ${l}`}>▼</Button>
                </li>
              ))}
            </ol>
            {orders[cls] && <Button variant="secondary" className="mt-2 !py-1 text-xs" onClick={() => save(null)}>Remettre l'ordre de l'école</Button>}
            <p className="mt-2 text-xs text-slate-500">La liste montre les matières du bulletin affiché ({current.student}). Une matière que cet élève ne suit pas n'y figure pas.</p>
          </>);
        })()}
      <label className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-700">Compétences affichées par matière sur le bulletin de cette classe :
              <select value={maxOf(cls)} onChange={(e) => { const next = { ...compMax, [cls]: Number(e.target.value) }; setCompMax(next); writeStored('ent-s-comp-max', next); }} className="rounded-md border border-slate-300 px-2 py-1">
                {[[0, 'toutes'], [3, '3'], [4, '4'], [5, '5'], [6, '6']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <span className="text-xs text-slate-500">(Relecture et carnets gardent tout)</span>
            </label>
          </Card>
      {cls === IMPORTED && <SpecialtiesPanel onChange={() => setVersion((v) => v + 1)} />}
      <div className="overflow-x-auto rounded-2xl bg-slate-100 p-4"><div className="bulletin-one min-w-[760px]"><BulletinSheet b={enrich(current)} /></div></div>
      </>)}
      <div className="bulletins-all hidden">{bulletins.map((x) => (
        <React.Fragment key={x.student}>
          <BulletinSheet b={enrich(x)} />
          {duplex && pagesOf(x.student) === 1 && <div className="blank-page" aria-hidden="true" />}
        </React.Fragment>
      ))}</div>
      {/* mesure hors écran, à la largeur et à la police d'impression */}
      <div ref={measureRef} className="bulletin-measure pointer-events-none fixed -left-[5000px] top-0" style={{ width: pageW(margin) }} aria-hidden="true">
        {bulletins.map((x) => (
          <div key={x.student} data-student={x.student}>
            <BulletinSheet b={enrich(x)} />
          </div>
        ))}
      </div>
    </div>
  );
}

// En ligne : toutes les classes importées, construites à partir des carnets des professeurs (serveur)
const ORDER = ['6e', '5e', '4e', '3e', '2de', '1re STMG', '1re Générale', 'Terminale STMG', 'Terminale Générale'];
function OnlineBulletins(props) {
  const [data, setData] = useState(null); const [err, setErr] = useState('');
  // professeur sur le bulletin : civilité + prénom d'usage tirés de sa fiche d'aujourd'hui (une fiche corrigée
  // compte tout de suite, sans renvoyer les classes)
  const liveFirsts = (r) => {
    if (!r) return r;
    const fiches = readStored('ent-s-fiches-agents') ?? {};
    const firsts = { ...(r.firsts ?? {}) };
    Object.keys(r.names ?? {}).forEach((id) => { if (fiches[id]) firsts[id] = teacherLabel(fiches[id]) || firsts[id]; });
    return { ...r, firsts };
  };
  const load = () => { setErr(''); Promise.all([fetchDocs('CARNET').then(termCarnets), fetchRoster(), fetchDoc(termDocKey('corrections')), fetchDocs('CONSEIL').catch(() => [])]).then(([carnets, roster, corr, conseil]) => setData({ carnets: Object.fromEntries(carnets.map((c) => [c.owner, c.value])), roster: liveFirsts(roster?.value ?? null), corrections: corr?.value ?? {}, ga: Object.fromEntries(conseil.map((d) => [d.key, d.value])) }), (e) => setErr(e.message)); };
  useEffect(load, []);
  // les notes et la relecture se font dans d'autres onglets : on relit quand on revient sur cette page
  useEffect(() => { const back = () => { if (document.visibilityState === 'visible') load(); }; document.addEventListener('visibilitychange', back); window.addEventListener('focus', back); return () => { document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); }; }, []);
  if (err) return <Card title="Bulletins"><p className="text-sm text-red-800">Les carnets n'ont pas pu être lus ({err}).</p><Button className="mt-3" onClick={load}>Réessayer</Button></Card>;
  if (!data) return <Card title="Bulletins"><p className="text-sm text-slate-600">Chargement des notes des professeurs…</p></Card>;
  const students = currentStudents();
  const tana = activeSite() === 'TANA';
  if (tana && students.length && !data.roster) return <TanaNotesImport empty onDone={load} />;
  if (!students.length || !data.roster) return <Card title="Bulletins"><p className="text-sm text-slate-700">{!students.length ? 'Aucun élève importé sur cet ordinateur : importez d\'abord le modèle Excel.' : 'Les classes n\'ont pas encore été envoyées aux professeurs (Notes reçues › Envoyer les classes).'}</p></Card>;
  const classes = [...new Set(students.map((s) => s.cls).filter(Boolean))].sort((a, b) => ((ORDER.indexOf(a) + 1) || 99) - ((ORDER.indexOf(b) + 1) || 99))
    .map((c) => [c, () => buildClassBulletins({ cls: c, students: currentStudents(), roster: data.roster, carnets: data.carnets, corrections: data.corrections, absences: (n) => termAbsences(n), term: TERM.label.replace('trimestre', 'Trimestre') })]);
  if (tana) return <div className="space-y-5"><BulletinsModuleInner {...props} classes={classes} councilGa={data.ga} />{TERM.id === 'T1' && <TanaNotesImport onDone={load} />}</div>;
  return <BulletinsModuleInner {...props} classes={classes} councilGa={data.ga} />;
}

export default function BulletinsModule(props) {
  const [ready] = useState(() => classesNow().length > 0);
  if (ONLINE && realData()) return <OnlineBulletins {...props} />;
  if (!ready) return (
    <Card title="Bulletins">
      <p className="text-sm text-slate-700">Aucun bulletin à préparer pour l'instant. Ils se construisent à partir des notes validées par les professeurs et des matières de chaque classe (ordre, coefficients, professeurs), à paramétrer avant les conseils.</p>
    </Card>
  );
  return <BulletinsModuleInner {...props} />;
}
