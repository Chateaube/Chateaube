import { fetchRoster, shortName, servicesFor } from '../online/roster.js';
import { sl } from '../rules/officialLabels.js';
import React, { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, Stat, StudentSelect } from './ui.jsx';
import { RulePanel } from './gradeUi.jsx';
import { fetchDoc, fetchDocs, saveDoc, onSync } from '../online/docs.js';
import { activeSite } from '../site.js';
import { buildCouncil, councilKey, rosterClasses, shortLabel, nameOf } from '../rules/onlineCouncil.js';
import { COUNCIL_DECISIONS, fmtAvg } from '../rules/grading.js';
import { COUNCIL_FLAGS, TERM } from '../data/grades.js';
import { GA_STATUS, saveText, saveDecision, submit, validate, sendBack, gaSheetRows, gaCorrections } from '../rules/generalAppreciation.js';
import { readXlsx, sheetRows } from '../xlsxRead.js';
import { checkAppreciation, autoFix } from '../rules/appreciation.js';
import { buildXlsx } from '../xlsx.js';
import { saveFile } from '../download.js';
import { printOnly } from '../print.js';
import { sheetKind } from '../rules/orientationSheet.js';
import CouncilOrientation from './CouncilOrientation.jsx';
import CouncilBooklet, { ClassOnePage, BookletCover, TeacherGrid, TeacherAttendance } from './CouncilBooklet.jsx';
import { TERMS, carnetForTerm } from '../rules/terms.js';
import { setSheetOwner } from './OrientationSheet.jsx';
import { studentLabel as sn } from '../studentNames.js';
import { termCarnets } from '../termView.js';

// Conseils de classe en ligne (Direction et secrétariat) : la grille se remplit toute seule avec les notes que
// les professeurs saisissent dans leur carnet. La décision et l'appréciation générale de chaque élève sont
// enregistrées sur le serveur (une fiche par élève) : le secrétariat les tape, la Direction les valide, depuis
// leur propre poste. La moyenne générale reste sur la grille : elle ne va jamais sur le bulletin.
const FLAG = Object.fromEntries(COUNCIL_FLAGS.map((f) => [f.id, f]));
const DECISION = Object.fromEntries(COUNCIL_DECISIONS.map((d) => [d.id, d]));
const tone = (v) => (v == null ? 'text-slate-400' : v < 10 ? 'text-red-700' : v >= 14 ? 'text-emerald-700' : 'text-slate-800');
const flagLine = (f) => `${f.subject} : ${f.flag ? FLAG[f.flag]?.label ?? f.flag : f.note}`;

export default function OnlineCouncil({ settings, role, go }) {
  const isDirection = role === 'DIRECTION';
  const [data, setData] = useState(null); const [err, setErr] = useState('');
  const [cls, setCls] = useState(null);
  const [current, setCurrent] = useState(null);
  const [open, setOpen] = useState(null);
  const [gaNote, setGaNote] = useState(''); const [gaMsg, setGaMsg] = useState(''); const [gaError, setGaError] = useState('');
  const [sync, setSync] = useState(null);
  const [printAll, setPrintAll] = useState(false); // livrets de toutes les classes, imprimés d'un coup
  useEffect(() => { if (!printAll) return; printOnly('.council-booklets-all', 'size: A4 portrait; margin: 10mm;', `Livrets de bord — ${TERM.label}`, { binding: true }); setPrintAll(false); }, [printAll]);
  const load = () => {
    setErr('');
    Promise.all([fetchDocs('CARNET'), fetchRoster(), fetchDocs('CONSEIL'), fetchDocs('ORIENTATION').catch(() => [])]).then(([carnets, roster, conseil, orientation]) => {
      // fiches d'orientation remplies par les élèves (2de, Terminale) : reprises pour la séance
      orientation.forEach((d) => d.value?.student && setSheetOwner(d.value.student, d.owner, d.value.sheet));
      const r = roster?.value ?? null;
      // trimestre précédent (évolution dans le livret de bord) : les mêmes carnets, vus pour ce trimestre-là
      const prevId = TERMS[TERMS.findIndex((t) => t.id === TERM.id) - 1]?.id ?? null;
      setData({ carnets: Object.fromEntries(termCarnets(carnets).map((c) => [c.owner, c.value])), prevId,
        prevCarnets: prevId ? Object.fromEntries(carnets.map((c) => [c.owner, carnetForTerm(c.value, prevId)])) : null, roster: r, ga: Object.fromEntries(conseil.map((d) => [d.key, d.value])), at: new Date() });
      setCls((c) => c ?? rosterClasses(r)[0] ?? null);
    }, (e) => setErr(e.message));
  };
  useEffect(load, []);
  useEffect(() => onSync((key, s) => { if (key.startsWith('conseil:')) setSync(s); }), []);

  const council = useMemo(() => (data && cls ? buildCouncil({ cls, roster: data.roster, carnets: data.carnets, defaultMin: settings?.grading?.minEvaluations ?? 4, subjectOrder: settings?.bulletin?.subjectOrder }) : null), [data, cls, settings]);
  if (err) return <Card title="Conseils de classe"><p className="text-sm text-red-800">Les notes n'ont pas pu être lues ({err}). Vérifiez la connexion.</p><Button className="mt-3" onClick={load}>Réessayer</Button></Card>;
  if (!data) return <Card title="Conseils de classe"><p className="text-sm text-slate-600">Chargement des notes des professeurs…</p></Card>;
  if (!data.roster || !cls) return <Card title="Conseils de classe"><p className="text-sm text-slate-700">{activeSite() === 'TANA' ? 'Aucune note encore en ligne : importez d\'abord les fiches de notes (Bulletins › Importer les notes).' : 'Les classes n\'ont pas encore été envoyées aux professeurs (Direction : Notes reçues › Envoyer les classes).'}</p></Card>;

  const { rows, subjects, entries, classAvg, generalStats } = council;
  const prevCouncil = data.prevCarnets ? buildCouncil({ cls, roster: data.roster, carnets: data.prevCarnets, defaultMin: settings?.grading?.minEvaluations ?? 4, subjectOrder: settings?.bulletin?.subjectOrder }) : null;
  const prev = prevCouncil ? Object.fromEntries(prevCouncil.rows.map((r) => [r.name, r])) : null;
  const prevLabel = data.prevId ? TERMS.find((t) => t.id === data.prevId)?.label : '';
  // grille imprimée : initiale du nom + prénom d'usage (« R. Aina ») ; deux élèves qui s'écriraient pareil
  // gardent leur nom complet pour ne pas les confondre
  const shortLabels = rows.map((r) => shortName(r.name));
  const printName = (n) => { const i = rows.findIndex((r) => r.name === n); return shortLabels.filter((x) => x === shortLabels[i]).length > 1 ? n : shortLabels[i] ?? n; };
  const specs = Object.fromEntries((data.roster.students ?? []).filter((s) => s.cls === cls).map((s) => [nameOf(s), s.specialties ?? []]));
  const name = current && rows.some((r) => r.name === current) ? current : rows[0]?.name;
  const gaOf = (n) => data.ga[councilKey(cls, n)] ?? {};
  const setGa = (n, entry) => {
    const key = councilKey(cls, n);
    setData((d) => ({ ...d, ga: { ...d.ga, [key]: entry } }));
    saveDoc(key, 'CONSEIL', null, { ...entry, cls, student: n });
  };
  const act = (fn) => { try { setGaError(''); fn(); } catch (e) { setGaError(e.message); } };
  const decisionOf = (r) => gaOf(r.name).decision ?? r.proposal;
  const pending = entries.filter((e) => !e.validated);
  const written = rows.filter((r) => gaOf(r.name).status === 'VALIDEE').length;
  const toValidate = rows.filter((r) => gaOf(r.name).status === 'A_VALIDER').map((r) => r.name);
  const row = rows.find((r) => r.name === name);
  const entry = name ? gaOf(name) : {};
  const appText = entry.text ?? '';
  const appCheck = checkAppreciation(appText, { decision: true, tutoiement: settings?.grading?.allowTutoiement !== false });

  const exportXlsx = () => saveFile(`conseil-${cls.replace(/\s+/g, '-')}-${TERM.id}.xlsx`, buildXlsx([{ name: `Conseil ${cls}`, rows: [
    [`Conseil de classe — ${cls} — ${TERM.label}`],
    ['Élève', ...subjects, 'Moy. G.', 'Avis des enseignants', 'Décision', 'Appréciation générale'],
    ...rows.map((r) => [r.name, ...subjects.map((s) => (r.avgs[s] == null ? '' : r.avgs[s])), r.general ?? '', r.flags.map(flagLine).join(' / '),
      DECISION[decisionOf(r)]?.label.replace('—', '').trim() ?? '', gaOf(r.name).status === 'VALIDEE' ? gaOf(r.name).text : '']),
    ['Moyenne de classe', ...subjects.map((s) => classAvg[s].avg ?? ''), generalStats.avg ?? ''],
  ] }]));

  // appréciations générales à corriger dans Excel : export de toutes les classes, réimport direct (texte remplacé et validé)
  const gaStudents = rosterClasses(data.roster).flatMap((c) => (data.roster.students ?? []).filter((s) => s.cls === c).map(nameOf)
    .sort((a, b) => a.localeCompare(b, 'fr')).map((n) => ({ key: councilKey(c, n), cls: c, student: n })));
  const exportGa = () => saveFile(`appreciations-generales-${TERM.id}.xlsx`, buildXlsx([{ name: 'Appréciations générales', rows: gaSheetRows(gaStudents, data.ga) }]));
  const importGa = async (file) => {
    setGaMsg('');
    try {
      const book = await readXlsx(await file.arrayBuffer());
      const known = new Set(gaStudents.map((x) => x.key));
      const list = Object.values(book).flatMap((sheet) => gaCorrections(sheetRows(sheet ?? []), data.ga)).filter((x) => known.has(x.key));
      if (!list.length) { setGaMsg('Aucune appréciation changée dans le fichier.'); return; }
      if (!window.confirm(`${list.length} appréciation(s) générale(s) vont être remplacées par le texte du fichier et validées (bulletin). Continuer ?`)) return;
      setData((d) => ({ ...d, ga: { ...d.ga, ...Object.fromEntries(list.map((x) => [x.key, x.entry])) } }));
      list.forEach((x) => saveDoc(x.key, 'CONSEIL', null, { ...x.entry, cls: x.cls, student: x.student }, { delay: 0 }));
      setGaMsg(`${list.length} appréciation(s) générale(s) corrigée(s) et validée(s) : le bulletin les reprend telles quelles.`);
    } catch (e) { setGaMsg(`Fichier illisible (${e.message}).`); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-navy-500">Conseil de classe · Direction et secrétariat uniquement</p>
          <h1 className="text-2xl font-semibold text-navy-900">Conseils de classe</h1>
          <p className="text-sm text-slate-600">{TERM.label} · notes lues à {data.at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
            {sync && <span className={sync.status === 'saved' ? ' text-emerald-700' : ' text-amber-700'}> · {sync.status === 'saved' ? '✓ avis enregistrés sur le serveur' : 'enregistrement en attente…'}</span>}</p>
        </div>
        <div className="flex flex-wrap items-end gap-2 print:hidden">
          <label className="text-xs font-medium text-slate-600">Classe
            <select value={cls} onChange={(e) => { setCls(e.target.value); setCurrent(null); setOpen(null); }} className="mt-1 block rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm">
              {rosterClasses(data.roster).map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <Button variant="secondary" onClick={load}>Actualiser les notes</Button>
          <Button variant="secondary" onClick={exportXlsx}>Exporter (Excel)</Button>
          {isDirection && <Button variant="secondary" onClick={exportGa}>Appréciations générales à corriger (Excel)</Button>}
          {isDirection && <label className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-navy-700 ring-1 ring-navy-200">Réimporter les appréciations corrigées<input type="file" accept=".xlsx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importGa(f); }} /></label>}
          <Button variant="secondary" onClick={() => printOnly('.council-print', 'size: A4 landscape; margin: 8mm;', `Grille du conseil de classe — ${cls} — ${TERM.label}`)}>Imprimer la grille des professeurs</Button>
          <Button variant="secondary" onClick={() => printOnly('.council-onepage', 'size: A4 landscape; margin: 8mm;', `Grille du bureau — ${cls} — ${TERM.label}`)}>Imprimer la grille du bureau (complète)</Button>
          <Button variant="secondary" onClick={() => setPrintAll(true)}>Imprimer tous les livrets</Button>
          <Button onClick={() => printOnly('.council-booklet', 'size: A4 portrait; margin: 10mm;', `Livret de bord — ${cls} — ${TERM.label}`, { binding: true })}>Imprimer le livret de bord</Button>
          {isDirection && <Button variant="secondary" onClick={() => go?.('bulletins')}>Bulletins</Button>}
        </div>
      </div>
      {gaMsg && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 ring-1 ring-emerald-200 print:hidden">{gaMsg}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:hidden">
        <Stat label="Moyenne générale de la classe" value={fmtAvg(generalStats.avg)} hint={generalStats.avg == null ? '' : `de ${fmtAvg(generalStats.min)} à ${fmtAvg(generalStats.max)}`} />
        <Stat label="Élèves sous 10 de moyenne" value={rows.filter((r) => r.general != null && r.general < 10).length} tone="red" />
        <Stat label="Saisies pas encore validées" value={`${pending.length} / ${entries.length}`} tone={pending.length ? 'amber' : 'green'} />
        <Stat label="Appréciations générales validées" value={`${written} / ${rows.length}`} />
      </div>

      <Card title="Saisies des professeurs" subtitle="Nombre de notes et validation, par matière">
        {entries.length === 0 ? <p className="text-sm text-slate-600">Aucun professeur n'a cette classe dans sa fiche.</p> : (
          <ul className="flex flex-wrap gap-2 text-xs">
            {entries.map((e) => (
              <li key={`${e.subject}|${e.teacher}`} className={`rounded-lg px-2.5 py-1.5 ring-1 ${e.validated ? 'bg-emerald-50 text-emerald-900 ring-emerald-200' : e.count < e.min ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'bg-white text-slate-700 ring-slate-200'}`}>
                <strong>{sl(e.subject, e.cls)}</strong> · {e.teacher} · {e.count} note{e.count > 1 ? 's' : ''}{e.count < e.min ? ` (min. ${e.min})` : ''} · {e.validated ? 'validé' : e.opened ? 'en cours' : 'carnet pas encore ouvert'}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={`Grille de notes — ${cls}`} subtitle="Moyennes /20 par matière · la moyenne générale reste sur la grille (jamais sur le bulletin)">
        <div className="-mx-5 overflow-x-auto" tabIndex={0} role="region" aria-label="Grille de notes du conseil">
          <table data-grid className="w-full text-sm">
            <thead>
              <tr className="border-y border-slate-100 bg-slate-50 text-xs text-slate-500">
                <th className="sticky left-0 z-10 bg-slate-50 px-4 py-2 text-left font-medium">Élève</th>
                {subjects.map((s) => <th key={s} className="px-1.5 py-2 text-center font-medium" title={s}>{shortLabel(s, cls)}</th>)}
                <th className="px-2 py-2 text-center font-semibold text-navy-900">Moy. G.</th>
                <th className="px-2 py-2 text-left font-medium">Avis des enseignants</th>
                <th className="px-3 py-2 text-left font-medium">Décision</th>
                <th className="px-2 py-2 text-center font-medium">Appr. gén.</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const g = gaOf(r.name);
                const grouped = Object.entries(r.flags.filter((f) => f.flag).reduce((acc, f) => ({ ...acc, [f.flag]: (acc[f.flag] ?? 0) + 1 }), {}));
                return (
                  <React.Fragment key={r.name}>
                    <tr className="border-b border-slate-100">
                      <td className="sticky left-0 z-10 bg-white px-4 py-2"><button type="button" onClick={() => setOpen(open === r.name ? null : r.name)} className="text-left font-medium text-slate-900 hover:text-navy-500">{sn(r.name)}</button></td>
                      {subjects.map((s) => <td key={s} className={`px-1.5 text-center tabular-nums ${r.avgs[s] === undefined ? 'bg-slate-50 text-slate-300' : tone(r.avgs[s])}`}>{r.avgs[s] === undefined ? '·' : fmtAvg(r.avgs[s])}</td>)}
                      <td className={`px-2 text-center font-semibold tabular-nums ${tone(r.general)}`}>{fmtAvg(r.general)}</td>
                      <td className="px-2"><div className="flex flex-wrap gap-1">
                        {grouped.map(([id, n]) => <Badge key={id} tone={FLAG[id]?.tone}>{FLAG[id]?.label ?? id}{n > 1 ? ` ×${n}` : ''}</Badge>)}
                        {r.flags.some((f) => f.note) && <Badge>remarque</Badge>}
                      </div></td>
                      <td className="px-3 py-1.5 text-xs">
                        <span className={g.decision === undefined ? 'text-slate-600' : 'font-medium text-slate-900'}>{DECISION[decisionOf(r)]?.label ?? '—'}</span>
                        {g.decision === undefined && r.proposal && <span className="block text-[10px] text-navy-500">proposition</span>}
                      </td>
                      <td className="px-2 text-center"><button type="button" onClick={() => setCurrent(r.name)} title="Rédiger l'appréciation générale">
                        {g.status ? <Badge tone={GA_STATUS[g.status][0]}>{GA_STATUS[g.status][1]}</Badge> : <Badge>à rédiger</Badge>}
                      </button></td>
                    </tr>
                    {open === r.name && (
                      <tr className="bg-slate-50"><td colSpan={subjects.length + 5} className="px-4 py-3 text-sm">
                        <p className="font-medium text-slate-800">Avis des enseignants pour {r.name}</p>
                        {r.flags.length === 0 ? <p className="text-slate-500">Aucun avis particulier.</p>
                          : <ul className="mt-1 space-y-0.5 text-slate-700">{r.flags.map((f, i) => <li key={i}>· {flagLine(f)} ({f.teacher})</li>)}</ul>}
                      </td></tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
            <tfoot>
              {['avg', 'min', 'max'].map((k) => (
                <tr key={k} className="bg-slate-50 text-xs text-slate-600">
                  <td className="sticky left-0 z-10 bg-slate-50 px-4 py-1.5 font-medium">{{ avg: 'Moyenne de classe', min: 'Minimum', max: 'Maximum' }[k]}</td>
                  {subjects.map((s) => <td key={s} className="px-1.5 text-center tabular-nums">{fmtAvg(classAvg[s][k])}</td>)}
                  <td className="px-2 text-center font-semibold tabular-nums">{fmtAvg(generalStats[k])}</td>
                  <td colSpan={3} />
                </tr>
              ))}
            </tfoot>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-500">Les moyennes changent dès qu'un professeur saisit une note : « Actualiser les notes » relit les carnets. « · » = matière que l'élève ne suit pas. Cliquer sur un nom affiche les avis détaillés.</p>
      </Card>

      {row && (
        <div className="grid gap-5 xl:grid-cols-[1fr_320px] xl:items-start print:hidden">
          <Card title="Avis du conseil : décision et appréciation générale"
            subtitle={isDirection ? `Tapées par vous, le secrétariat ou la CPE · ${written} / ${rows.length} validées${toValidate.length ? ` · ${toValidate.length} à valider` : ''}` : 'Tapez d\'après les notes de la Direction, puis envoyez-les-lui pour validation'}>
            {isDirection && toValidate.length > 0 && (
              <p className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">À valider : {toValidate.map((n) => <button key={n} type="button" onClick={() => setCurrent(n)} className="font-medium underline">{n}</button>)}</p>
            )}
            <StudentSelect students={rows.map((r) => r.name)} value={name} onChange={setCurrent} suffix={(n) => (gaOf(n).status ? `  · ${GA_STATUS[gaOf(n).status][1]}` : '')} />
            <p className="mt-3 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Moyenne générale {fmtAvg(row.general)} · {DECISION[decisionOf(row)]?.label} · {row.flags.length ? row.flags.map(flagLine).join(' / ') : 'aucun avis particulier'}
            </p>
            {/* mention du conseil : à cocher ; la suggestion vient de la moyenne (et des avis des professeurs). Seule une mention
                cochée figure sur le bulletin. */}
            <fieldset className="mt-3">
              <legend className="text-xs font-medium text-slate-600">Mention du conseil (imprimée sur le bulletin)
                {row.proposal && <span className="ml-1 font-normal text-navy-700">· suggestion : {DECISION[row.proposal]?.label} (moyenne {fmtAvg(row.general)})</span>}</legend>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[...COUNCIL_DECISIONS.filter((d) => d.id), { id: '', label: 'Aucune' }].map((d) => {
                  const on = entry.decision === d.id || (d.id === '' && entry.decision === '');
                  return (
                    <button key={d.id || 'aucune'} type="button" role="checkbox" aria-checked={on} onClick={() => act(() => setGa(name, saveDecision(entry, on ? undefined : d.id, role)))}
                      className={`rounded-full px-3 py-1 text-sm font-medium ring-1 ${on ? (d.tone === 'red' ? 'bg-red-700 text-white ring-red-700' : 'bg-navy-700 text-white ring-navy-700') : d.id && d.id === row.proposal ? 'bg-navy-50 text-navy-900 ring-navy-400' : 'bg-white text-slate-700 ring-slate-300'}`}>
                      {on ? '☑' : '☐'} {d.label}{!on && d.id && d.id === row.proposal ? ' · suggérée' : ''}
                    </button>
                  );
                })}
              </div>
              {entry.decision === undefined && <p className="mt-1 text-[11px] text-slate-500">Rien de coché : pas de mention sur le bulletin.</p>}
            </fieldset>
            {entry.status && <p className="mt-2 text-xs">État : <Badge tone={GA_STATUS[entry.status][0]}>{GA_STATUS[entry.status][1]}</Badge>{entry.by && <span className="ml-2 text-slate-500">tapée par {{ DIRECTION: 'la Direction', BUREAU: 'le secrétariat', VIE_SCOLAIRE: 'la CPE' }[entry.by] ?? entry.by}</span>}{entry.note && <span className="ml-2 text-red-700">Remarque de la Direction : {entry.note}</span>}</p>}
            <textarea spellCheck lang="fr" rows={4} value={appText} onChange={(e) => act(() => setGa(name, saveText(entry, e.target.value, role)))}
              aria-label="Appréciation générale du conseil de classe" placeholder="Appréciation générale du conseil de classe…" className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            {gaError && <p className="mt-1 text-sm text-red-700">{gaError}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <Button variant="secondary" disabled={!appText.trim() || autoFix(appText) === appText.trim()} onClick={() => act(() => setGa(name, saveText(entry, autoFix(appText), role)))}>Corriger la forme</Button>
              {!isDirection && <Button disabled={!appText.trim() || entry.status === 'A_VALIDER'} onClick={() => act(() => setGa(name, submit(entry, role)))}>{entry.status === 'A_VALIDER' ? 'Envoyée à la Direction' : 'Envoyer à la Direction'}</Button>}
              {isDirection && <Button disabled={!appText.trim() || entry.status === 'VALIDEE'} onClick={() => act(() => setGa(name, validate(entry, 'DIRECTION', appText)))}>{entry.status === 'VALIDEE' ? 'Validée' : 'Valider'}</Button>}
              {isDirection && entry.status === 'A_VALIDER' && (
                <span className="flex flex-wrap gap-2">
                  <input value={gaNote} onChange={(e) => setGaNote(e.target.value)} placeholder="Remarque pour le secrétariat" className="rounded-md border border-slate-300 px-2 py-1 text-sm" />
                  <Button variant="secondary" onClick={() => act(() => { setGa(name, sendBack(entry, 'DIRECTION', gaNote)); setGaNote(''); })}>Renvoyer</Button>
                </span>
              )}
              <Button variant="ghost" className="ml-auto" disabled={rows.findIndex((r) => r.name === name) === rows.length - 1}
                onClick={() => setCurrent(rows[rows.findIndex((r) => r.name === name) + 1].name)}>Élève suivant ›</Button>
            </div>
            <p className="mt-2 text-xs text-slate-500">Enregistré sur le serveur à chaque frappe. Seules les appréciations validées par la Direction vont sur le bulletin.</p>
          </Card>
          <Card title="Contrôleur de rédaction"><RulePanel result={appCheck} /></Card>
        </div>
      )}

      {sheetKind(cls) && <CouncilOrientation cls={cls} role={role} />}

      <CouncilBooklet cls={cls} termLabel={TERM.label} rows={rows} subjects={subjects} classAvg={classAvg} generalStats={generalStats} entries={entries} decisionOf={decisionOf} gaOf={gaOf} flagLine={flagLine} prev={prev} prevLabel={prevLabel} printName={printName} specs={specs} />
      {printAll && (() => {
        const opts = { roster: data.roster, defaultMin: settings?.grading?.minEvaluations ?? 4, subjectOrder: settings?.bulletin?.subjectOrder };
        const all = rosterClasses(data.roster).map((c) => {
          const co = buildCouncil({ cls: c, carnets: data.carnets, ...opts });
          const pc = data.prevCarnets ? buildCouncil({ cls: c, carnets: data.prevCarnets, ...opts }) : null;
          const ga = (n) => data.ga[councilKey(c, n)] ?? {};
          const dec = (r) => ga(r.name).decision ?? r.proposal;
          const short = co.rows.map((r) => shortName(r.name));
          const pn = (n) => { const i = co.rows.findIndex((r) => r.name === n); return short.filter((x) => x === short[i]).length > 1 ? n : short[i] ?? n; };
          return { c, co, pc, ga, dec, pn };
        });
        const cover = all.map(({ c, co, dec }) => ({ cls: c, n: co.rows.length, avg: co.generalStats.avg, low: co.rows.filter((r) => r.general != null && r.general < 10).length,
          good: co.rows.filter((r) => /FELICITATIONS|COMPLIMENTS|ENCOURAGEMENTS/.test(dec(r) ?? '')).length, warn: co.rows.filter((r) => /AVERT/.test(dec(r) ?? '')).length }));
        return (
          <div className="council-booklets-all hidden">
            <BookletCover termLabel={TERM.label} classes={cover} />
            {all.map(({ c, co, pc, ga, dec, pn }) => <CouncilBooklet key={c} bare cls={c} termLabel={TERM.label} rows={co.rows} subjects={co.subjects} classAvg={co.classAvg} generalStats={co.generalStats} entries={co.entries}
              decisionOf={dec} gaOf={ga} flagLine={flagLine} prev={pc ? Object.fromEntries(pc.rows.map((r) => [r.name, r])) : null} prevLabel={prevLabel} printName={pn}
              specs={Object.fromEntries((data.roster.students ?? []).filter((s) => s.cls === c).map((s) => [nameOf(s), s.specialties ?? []]))} />)}
            <TeacherAttendance termLabel={TERM.label} teachers={Object.keys(data.roster.services ?? {}).map((tid) => ({ name: data.roster.firsts?.[tid] || data.roster.names?.[tid] || '', classes: [...new Set(servicesFor(data.roster, tid).map((x) => x.cls))].sort((a, b) => rosterClasses(data.roster).indexOf(a) - rosterClasses(data.roster).indexOf(b)) }))
              .filter((t) => t.name && t.classes.length).sort((a, b) => a.name.localeCompare(b.name, 'fr'))} />
          </div>
        );
      })()}
      <ClassOnePage cls={cls} termLabel={TERM.label} rows={rows} subjects={subjects} classAvg={classAvg} generalStats={generalStats} decisionOf={decisionOf} entries={entries} vdcOf={(n) => gaOf(n).vdcNote} specs={specs} prev={prev} printName={printName} />
      <TeacherGrid cls={cls} termLabel={TERM.label} rows={rows} subjects={subjects} classAvg={classAvg} generalStats={generalStats} prev={prev} printName={printName} vdcOf={(n) => gaOf(n).vdcNote} />
    </div>
  );
}
