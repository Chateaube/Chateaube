// Tana : fiches des professeurs sans compte de connexion (les comptes viendront plus tard). Créées à partir de la
// liste « Personnel » de l'import et reliées aux carnets des fiches de notes (même compte « tana-… »).
import React, { useEffect, useState } from 'react';
import { Button, Card } from './ui.jsx';
import AgentForm, { EMPTY_AGENT, serviceText } from './AgentForm.jsx';
import { usePersistent } from '../persist.js';
import { loadImport } from '../importStore.js';
import { fetchDoc } from '../online/docs.js';
import { buildTanaFiches } from '../rules/tanaNotes.js';

export default function TanaTeacherFiches() {
  const [fiches, setFiches] = usePersistent('ent-s-fiches-agents', {});
  const [roster, setRoster] = useState(undefined);
  const [msg, setMsg] = useState('');
  const [edit, setEdit] = useState(null); // { id, value }
  useEffect(() => { fetchDoc('roster').then((d) => setRoster(d?.value ?? null), () => setRoster(null)); }, []);
  const assignments = loadImport()?.assignments ?? [];
  const mine = Object.entries(fiches ?? {}).filter(([id]) => id.startsWith('tana-'))
    .sort(([, a], [, b]) => `${a.last} ${a.first}`.localeCompare(`${b.last} ${b.first}`, 'fr'));
  const create = () => {
    const r = buildTanaFiches({ assignments, roster, fiches: fiches ?? {}, empty: EMPTY_AGENT });
    setFiches(r.fiches);
    setMsg(r.added ? `${r.added} fiche${r.added > 1 ? 's' : ''} créée${r.added > 1 ? 's' : ''} (${r.matched} reliée${r.matched > 1 ? 's' : ''} aux notes importées).` : 'Toutes les fiches existent déjà : rien n\'a été remplacé.');
  };
  return (
    <Card title="Professeurs de Tana" subtitle="Fiches sans compte de connexion pour l'instant ; leur prénom d'usage s'imprime sur les bulletins.">
      {msg && <p role="status" className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{msg}</p>}
      <Button disabled={roster === undefined || (!assignments.length && !roster)} onClick={create}>Créer les fiches à partir de la liste des professeurs</Button>
      {!assignments.length && !roster && <p className="mt-2 text-sm text-slate-600">Aucune liste de professeurs dans l'import de Tana (onglet « 3 Personnel »).</p>}
      {mine.length > 0 && (
        <ul className="mt-4 divide-y divide-slate-100">
          {mine.map(([id, f]) => (
            <li key={id} className="py-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 text-sm"><span className="font-medium text-slate-900">{f.last} {f.first}</span>{f.usual ? <span className="text-slate-500"> · {f.civility === 'Madame' ? 'Mme' : f.civility === 'Monsieur' ? 'M.' : ''} {f.usual}</span> : null}
                  <span className="block text-xs text-slate-500">{serviceText(f.services ?? []) || 'aucune matière'}</span></p>
                <Button variant="secondary" className="!py-1 text-xs" onClick={() => setEdit(edit?.id === id ? null : { id, value: { ...EMPTY_AGENT, ...f } })}>{edit?.id === id ? 'Fermer' : 'Modifier'}</Button>
              </div>
              {edit?.id === id && (
                <div className="mt-3 rounded-xl bg-slate-50 p-3">
                  <AgentForm value={edit.value} onChange={(value) => setEdit({ id, value })} withAccount={false} />
                  <div className="mt-3 flex gap-2">
                    <Button disabled={!edit.value.first?.trim() && !edit.value.last?.trim()} onClick={() => { setFiches({ ...fiches, [id]: { ...edit.value, site: 'TANA' } }); setEdit(null); setMsg('Fiche enregistrée.'); }}>Enregistrer</Button>
                    <Button variant="secondary" onClick={() => setEdit(null)}>Annuler</Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
