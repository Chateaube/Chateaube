import React, { useEffect, useState } from 'react';
import { supabase, ONLINE } from '../online/client.js';

// Direction : prévient quand une mise à jour du serveur (fichier SQL du dossier supabase) n'est pas installée.
// Depuis la mise à jour 15, le serveur dit lui-même lesquelles sont installées (ent_installed) ; avant, on
// devine à partir de quelques fonctions. Aucune écriture.
const UPDATES = [
  ['10', '10_supabase.sql', 'base de l\'ENT'], ['20', '20_comptes.sql', 'comptes'], ['30', '30_carnets.sql', 'carnets de notes'],
  ['40', '40_eleves.sql', 'portail des élèves'], ['50', '50_conseils.sql', 'conseils de classe'], ['60', '60_partage.sql', 'partage de l\'équipe'],
  ['70', '70_classes_communes.sql', 'classes communes'], ['80', '80_partage_professeurs.sql', 'rubriques des professeurs'],
  ['90', '90_sites.sql', 'deux sites (Tamatave / Tana)'], ['100', '100_connexion.sql', 'connexion protégée et numéros de reçus'],
  ['110', '110_connexion_3_essais.sql', 'connexion : essais limités'], ['120', '120_vie_scolaire_eleves.sql', 'vie scolaire dans le portail des élèves'],
  ['130', '130_droits_professeurs.sql', 'droits des professeurs resserrés'], ['140', '140_connexion_progressive.sql', 'blocage progressif de la connexion'],
  ['150', '150_suivi_mises_a_jour.sql', 'suivi des mises à jour'], ['160', '160_controle_donnees.sql', 'contrôle des données par le serveur'],
  ['170', '170_notes_eleves.sql', 'notes envoyées aux élèves par les professeurs'],
  ['180', '180_securite_supabase.sql', 'avertissements de sécurité de Supabase'],
  ['190', '190_fiches_eleves_professeurs.sql', 'fiches des élèves : chaque professeur ne lit que ses classes'],
  ['200', '200_appreciation_generale_cpe.sql', 'la CPE saisit les appréciations générales avec vous (sans voir les notes)'],
  ['210', '210_vues_protegees.sql', 'vues protégées (alerte Security Definer View)'],
  ['220', '220_demandes_certificats.sql', 'certificats de scolarité demandés en ligne par les élèves'],
  ['230', '230_journal_mails.sql', 'journal des e-mails aux parents (relances, absences) : évite les doublons'],
  ['240', '240_profs_tana.sql', 'professeurs de Tana : leurs classes et leur carnet de notes de Tana seulement'],
  ['250', '250_appel_professeurs.sql', 'appel en ligne des professeurs : leurs absences et retards, sans justifier'],
  ['260', '260_cahier_de_textes.sql', 'cahier de textes en ligne : chaque professeur ses séances, chaque élève celui de sa classe'],
  ['270', '270_comptes_parents.sql', 'comptes des parents : chacun voit seulement ses enfants, en lecture'],
  ['280', '280_fermeture_ent.sql', 'mettre l\'ENT en refonte le temps d\'une modification (la Direction garde l\'accès)'],
  ['290', '290_droits_resserres.sql', 'droits resserrés : hors comptes, frais des familles, examens blancs, cahier de textes, carnets de Tana'],
];
const missing = (e) => e && /PGRST202|Could not find the function|does not exist|404/i.test(`${e.code} ${e.message}`);
// avant la mise à jour 15 : quelques fonctions témoins
const LEGACY = [['90', () => supabase.rpc('ent_my_sites')], ['100', () => supabase.rpc('ent_login_check', { p_login: '', p_code: '' })],
  ['130', () => supabase.rpc('ent_prof_lines_ok', { o: null, n: null, me: '' })], ['140', () => supabase.rpc('ent_locked_logins')]];

export async function serverStatus() {
  const { data, error } = await supabase.rpc('ent_installed');
  if (!error && Array.isArray(data) && data.length) return { known: true, todo: UPDATES.filter(([n]) => !data.includes(n)) };
  const absent = await Promise.all(LEGACY.map(async ([n, call]) => { const { error: e } = await call(); return missing(e) ? n : null; }));
  return { known: false, todo: UPDATES.filter(([n]) => n === '150' || absent.includes(n)) };
}

export default function ServerUpdates() {
  const [todo, setTodo] = useState([]);
  useEffect(() => { if (ONLINE) serverStatus().then((r) => setTodo(r.todo), () => {}); }, []);
  if (!todo.length) return null;
  return (
    <div role="status" className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
      <strong>Mise à jour du serveur à installer</strong> (Supabase › SQL Editor, une à la fois, dans cet ordre) :
      <ol className="mt-1 list-decimal pl-5">{todo.map(([n, f, w]) => <li key={n}><span className="font-mono text-xs">{f}</span> — {w}</li>)}</ol>
      <p className="mt-1 text-xs">Fichiers du dossier « supabase » du projet ; mode d'emploi dans LISEZMOI.</p>
    </div>
  );
}
