import React from 'react';
import ActivityJournal from './ActivityJournal.jsx';
import { FermetureRappel } from './Fermeture.jsx';
import ServerUpdates from './ServerUpdates.jsx';
import { PulseCard, UpcomingCard, TodoCard, FinanceCard } from './HomeBlocks.jsx';
import { notificationsFor } from '../notify.js';
import { Tuile } from './Cahier.jsx';
import { me } from '../identity.js';
import { realData } from '../demoData.js';

// Accueil de la Direction, dans l'ordre demandé :
// 1. l'école aujourd'hui ou cette semaine (chiffres cliquables) et, à droite, ce qui est en cours ou à venir ;
// 2. « À faire » : décisions et tâches réunies ; 3. « Ce qui s'est passé », par service, avec accès direct.
// Deux colonnes sans vide : l'école puis « À faire » | les finances puis ce qui arrive ; même ordre qu'avant sur téléphone.
export default function DirectionDashboard({ account, settings, go, site = 'TMV' }) {
  const n = notificationsFor('DIRECTION', { account });
  const count = n.urgent.length + n.todo.filter((x) => x.id !== 'tasks').length;
  return (
    <div className="space-y-3">
      <div className="tete">
        <div>
          <h1 className="grand">Bonjour {realData() ? me('DIRECTION') : account.name.replace(/ \(.*\)$/, '')}</h1>
          <p>{count ? `${count} point${count > 1 ? 's' : ''} à traiter` : 'Rien d\'urgent'}</p>
        </div>
        <div className="tus">
          {[['eleves', 'Élèves', 'eleves', 'Dossiers, portail'], ['vie-scolaire', 'Vie scolaire', 'vs', 'Absences, retards'], ['notes', 'Notes', 'bulletins', 'Bulletins, relevés'], ['mock-exams', 'Examens', 'mock-exams', 'Examens blancs'], ['professeurs', 'Professeurs', 'timetable', 'Emplois du temps'], ['accounting', 'Caisse', 'accounting', 'Entrées, sorties']].map(([id, nom, to, note]) => <Tuile key={id} id={id} nom={nom} note={note} onClick={() => go(to)} />)}
        </div>
      </div>
      <FermetureRappel />
      <ServerUpdates />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="contents lg:block lg:space-y-3"><PulseCard go={go} /><div className="order-2"><TodoCard role="DIRECTION" account={account} go={go} /></div></div>
        <div className="contents lg:block lg:space-y-3"><div className="order-1"><FinanceCard go={go} settings={settings} /></div><div className="order-3"><UpcomingCard settings={settings} go={go} max={6} /></div></div>
      </div>
      <ActivityJournal go={go} />
    </div>
  );
}
