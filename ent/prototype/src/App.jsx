import React, { useEffect, useRef, useState } from 'react';
import SavedBadge from './components/SavedBadge.jsx';
import IdleGuard from './components/IdleGuard.jsx';
import RosterAutoSync from './components/RosterAutoSync.jsx';
import { autoNotifyParents } from './attendanceStore.js';
import { mailAbsences } from './online/parentMail.js';

// parents prévenus automatiquement à 8 h, 14 h et 17 h (ce qui a été saisi avant chaque envoi)
function ParentsAutoNotify() {
  // en ligne : chaque absence ou retard signalé part aussi par e-mail aux parents (une seule fois, le serveur y veille)
  React.useEffect(() => { const run = () => { try { mailAbsences(autoNotifyParents()).catch(() => {}); } catch { /* rien */ } }; run(); const t = setInterval(run, 5 * 60 * 1000); return () => clearInterval(t); }, []);
  return null;
}
import NotesReceived from './components/NotesReceived.jsx';
import NewPrograms from './components/NewPrograms.jsx';
import StudentFaq from './components/StudentFaq.jsx';
import MyGrades from './components/MyGrades.jsx';
import OnlineStudentPortal from './components/OnlineStudentPortal.jsx';
import StudentAccounts from './components/StudentAccounts.jsx';
import { DEMO_STUDENT } from './data/demoStudent.js';
import OnlineParentPortal from './components/OnlineParentPortal.jsx';
import AbsentAtTests from './components/AbsentAtTests.jsx';
import AppreciationsReview from './components/AppreciationsReview.jsx';
import ComingSoon from './components/ComingSoon.jsx';
import { withSchoolFeatures, syncSchoolFeatures } from './online/school.js';

// Rubriques déjà utilisables en ligne par tout le personnel (les autres : « fonction en cours de création »)
const STAFF_LATER = ['messages', 'oversight-grades', 'oversight-homework'];
// professeurs : rubriques ouvertes en ligne en plus du carnet (données partagées : online/shared.js, groupes classe / ecole)
const TEACHER_READY = ['class-timetable', 'teacher-guide', 'discipline', 'student-file', 'mock-exams', 'grade-sheets', 'school-life'];
// rubriques de Tamatave seulement, cachées quand on travaille sur Tana : comptes élèves (pas encore d'élèves en ligne à
// Tana) et mobilité Tamatave → Tana. Notes, grilles, absents aux évaluations, appréciations : documents de Tana.
const TANA_LATER = ['eleves-portail', 'students'];
const ONLINE_READY = ['grades', 'absents-devoirs', 'agenda']; // carnet de notes en ligne (le reste suit à la bascule de décembre)
const COMING_TEXT = {
  grades: 'La saisie des notes en ligne ouvre très prochainement. En attendant, gardez vos notes comme d\'habitude : vous les recopierez ici évaluation par évaluation.',
  'grade-sheets': 'Les grilles de notes arrivent avec la saisie des notes en ligne.',
  default: 'Cette rubrique sera ouverte lors de la bascule complète sur l\'ENT. Pour l\'instant, on continue comme d\'habitude.',
};
import { hasRealData, purgeExpired, wipeLocalData, REAL_DATA_IDLE_DAYS } from './privacy.js';
import { Icon, Avatar } from './components/ui.jsx';
import DirectionDashboard from './components/DirectionDashboard.jsx';
import BookingModule from './components/BookingModule.jsx';
import GradebookModule from './components/GradebookModule.jsx';
import CouncilScreen from './components/CouncilScreen.jsx';
import CpeAppreciations from './components/CpeAppreciations.jsx';
import VieScolaireModule from './components/VieScolaireModule.jsx';
import BureauHome from './components/BureauHome.jsx';
import HomeworkModule from './components/HomeworkModule.jsx';
import FollowUpModule from './components/FollowUpModule.jsx';
import SettingsModule from './components/SettingsModule.jsx';
import AccountingModule from './components/AccountingModule.jsx';
import StaffModule from './components/StaffModule.jsx';
import TeacherPortal from './components/TeacherPortal.jsx';
import { TermsGate } from './components/InternalResources.jsx';
import FamilyPortal from './components/FamilyPortal.jsx';
import InscriptionsModule from './components/InscriptionsModule.jsx';
import ManualsModule from './components/ManualsModule.jsx';
import LibraryModule from './components/LibraryModule.jsx';
import GradeSheets from './components/GradeSheets.jsx';
import AttendanceModule from './components/AttendanceModule.jsx';
import FeedbackModule, { FeedbackButton } from './components/Feedback.jsx';
import TeacherOversight from './components/TeacherOversight.jsx';
import Messenger from './components/Messenger.jsx';
import ImportModule from './components/ImportModule.jsx';
import BulletinsModule from './components/BulletinsModule.jsx';
import StudentList from './components/StudentList.jsx';
import AnnouncementsModule from './components/AnnouncementsModule.jsx';
import AgendaModule from './components/AgendaModule.jsx';
import BookCatalog from './components/BookCatalog.jsx';
import TeachingHours from './components/TeachingHours.jsx';
import ProgramsModule from './components/ProgramsModule.jsx';
import TeacherGuide from './components/TeacherGuide.jsx';
import MockExamsModule from './components/MockExamsModule.jsx';
import CareModule from './components/CareModule.jsx';
import InventoryModule from './components/InventoryModule.jsx';
import TimetableChanges from './components/TimetableChanges.jsx';
import InternalResources from './components/InternalResources.jsx';
import SignaturesModule, { CertRequestsWatch } from './components/SignaturesModule.jsx';
import { CASH_ACCOUNTS, duesStatus, accountsKey } from './components/CollectPayment.jsx';
import { setTuitionLookup } from './online/schoolNews.js';
import { feesFlag } from './rules/certFees.js';
import { readStored } from './persist.js';
import { PublicPreregistration } from './components/FamilyRequests.jsx';
import SchoolLifeModule from './components/SchoolLifeModule.jsx';
import MandatesAdmin from './components/MandatesAdmin.jsx';
import CpeHome from './components/CpeHome.jsx';
import { notificationsFor, countsByScreen, markSeen } from './notify.js';
import { useAmbiance } from './ambianceRuntime.js';
import AmbianceBand from './components/AmbianceNote.jsx';
import AmbianceEffects from './components/AmbianceEffects.jsx';
import { featureVisible } from './features.js';
import AccessRights from './components/AccessRights.jsx';
import FollowUpsModule from './components/FollowUpsModule.jsx';
import TimetableView from './components/TimetableView.jsx';
import ReadOnlyGuard from './components/ReadOnlyGuard.jsx';
import { applyAccess, DIRECTION_ONLY } from './rules/access.js';
import { DIRECTION_TREE, arrangeNav } from './rules/navigation.js';
import { MENU_LAYOUT, buildMenu, hubOf } from './rules/menuLayout.js';
import { today } from './clock.js';
import StudentTimeline from './components/StudentTimeline.jsx';
import { loadLargeText, applyLargeText } from './textSize.js';
import GlobalSearch, { loadFavorites, toggleFavorite } from './components/GlobalSearch.jsx';
import pillar from './assets/pilier.png';
import { useScreenGuard } from './screenGuard.js';
import { ESSAI } from './essai.js';
// pages masquées en cas de capture d'écran ou de changement d'application (voir screenGuard.js)
const GUARDED_SCREENS = new Set(['teacher-guide', 'resources', 'programs', 'new-programs']);
import { useOnline } from './online.js';

import { DEFAULT_SETTINGS } from './data/settings.js';
import { setSaturdayColles } from './rules/discipline.js';
import { setJustifyCalendar } from './rules/attendance.js';
import { DIRECTION_ACCOUNTS } from './data/demo.js';
import TimetableHub from './components/TimetableHub.jsx';
import { me, loadMe, forgetMe, ROLES } from './identity.js';
import WhoAmI from './components/WhoAmI.jsx';
import ScreenBoundary from './components/ScreenBoundary.jsx';
import AccountsModule from './components/AccountsModule.jsx';
import TanaTeacherFiches from './components/TanaTeacherFiches.jsx';
import { ONLINE, signOut, espaceKey, rememberPref } from './online/client.js';
import { currentRoster, servicesFor } from './online/roster.js';
import { remoteCarnetId } from './gradebookStore.js';
import { loadTimetable } from './timetableStore.js';
import { activeSite, allowedSites, switchSite } from './site.js';
import { signOutAndWipe } from './online/logout.js';
import { sharedPending } from './online/shared.js';
import { hasPending } from './online/docs.js';
import { askConfirm } from './components/Dialogs.jsx';
import TermSwitch from './components/TermSwitch.jsx';
import { TERM, onTermChange } from './termState.js';

// Un portail par profil (cf. docs/02-architecture-ux.md, matrice des droits).
// Direction = administrateur (accès à tout). Bureau = administration / économat,
// avec accès à la Vie scolaire ; la Vie scolaire n'a pas accès au Bureau.
// Les entrées sans `screen` existent dans l'architecture mais pas dans ce prototype.
const VIE_SCOLAIRE = { id: 'vs', label: 'Absences, retards et punitions', icon: 'users', screen: VieScolaireModule };
const COUNCIL = { id: 'council', label: 'Conseils de classe', icon: 'cap', screen: CouncilScreen };
const BULLETINS = { id: 'bulletins', label: 'Bulletins', icon: 'pen', screen: BulletinsModule };
const BOOKING = { id: 'booking', label: 'Réservations de matériel', icon: 'calendar', screen: BookingModule, feature: 'reservations' };
const INSCRIPTIONS = { id: 'enrol', label: 'Inscriptions et fiches élèves', icon: 'users', screen: InscriptionsModule };
// Suivi des professeurs : notes et appréciations + cahier de textes, sur un seul écran (deux onglets)
const OVERSIGHT = [
  { id: 'oversight-grades', label: 'Suivi des professeurs', icon: 'pen', screen: (p) => <TeacherOversight {...p} view="grades" /> },
];
const OVERSIGHT_HOMEWORK = { id: 'oversight-homework', label: 'Cahiers de textes', icon: 'calendar', feature: 'cahier-textes', screen: (p) => <TeacherOversight {...p} view="homework" /> };
const MESSAGES = { id: 'messages', label: 'Messages', icon: 'bell', screen: ({ role }) => (
  <div className="space-y-4">
    <div><p className="text-sm font-semibold text-navy-500">Professeurs, élèves, parents et personnel · texte et photos</p><h1 className="text-2xl font-semibold text-navy-900">Messages</h1></div>
    <Messenger audience={role === 'ENSEIGNANT' ? 'TEACHER' : 'STAFF'} />
  </div>
) };
const MANUALS = { id: 'manuals', label: 'Manuels scolaires', icon: 'cap', screen: ManualsModule };
const FEEDBACK = { id: 'feedback', label: 'Avis et idées', icon: 'bell', screen: FeedbackModule };
const LIBRARY = { id: 'library', label: 'Bibliothèque', icon: 'pen', screen: LibraryModule, feature: 'bibliotheque' };
// Gestion des agents (en ligne) : une seule liste, l'accès à l'ENT et la fiche de chaque personne
function StaffHub({ settings }) {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-semibold text-navy-500">Administration</p>
        <h1 className="text-2xl font-semibold text-navy-900">Gestion des agents</h1>
        <p className="text-sm text-slate-600">Une ligne par personne : son accès à l'ENT (identifiant, code) et sa fiche (contrat, entrée, sortie).</p>
      </div>
      <AccountsModule embedded settings={settings} />
      {activeSite() === 'TANA' && <TanaTeacherFiches />}
    </div>
  );
}
// en ligne, une fois les élèves en place : la page s'ouvre sur la sauvegarde (l'import est rangé derrière un bouton)
const IMPORT = { id: 'import', label: ONLINE ? 'Sauvegarder' : 'Importer et sauvegarder', icon: 'swap', screen: ImportModule };
// en construction : Direction seulement (pas dans le menu des professeurs)
// mode d'emploi des professeurs (notes, appréciations, compétences) : professeurs et Direction
// professeurs : emploi du temps complet des classes qu'ils ont en cours (envoyé avec « Envoyer les classes »)
function ClassTimetable(p) {
  if (!ONLINE) return <TimetableView {...p} onlyClasses={[...new Set(loadTimetable().filter((s) => s.teacherId === 'p1').map((s) => s.cls))]} />;
  const roster = currentRoster();
  const classes = [...new Set(servicesFor(roster, remoteCarnetId()).map((s) => s.cls))];
  if (!roster?.timetable?.length) return (
    <div className="rounded-2xl bg-white p-5 shadow-soft">
      <h1 className="text-xl font-semibold text-navy-900">Emploi du temps des classes</h1>
      <p className="mt-2 text-sm text-slate-600">L'emploi du temps des classes n'a pas encore été envoyé par la Direction : il apparaîtra ici après le prochain envoi des classes.</p>
    </div>
  );
  return <TimetableView {...p} slots={roster.timetable} onlyClasses={classes} />;
}
const CLASS_TIMETABLE = { id: 'class-timetable', label: 'Emploi du temps des classes', icon: 'clock', screen: ClassTimetable };
const TEACHER_GUIDE = { id: 'teacher-guide', label: 'Mode d\'emploi', icon: 'book', screen: TeacherGuide };
const PROGRAMS = { id: 'programs', label: 'Programmes et progression', icon: 'cap', screen: ProgramsModule };
const NEW_PROGRAMS = { id: 'new-programs', label: 'Nouveaux programmes', icon: 'cap', screen: NewPrograms };
// site d'essai : questions fréquentes des élèves (brouillons à valider par la Direction)
const FAQ = { id: 'faq', label: 'Questions fréquentes', icon: 'book', screen: StudentFaq };
const GRADE_SHEETS = { id: 'grade-sheets', label: 'Grilles de notes', icon: 'pen', screen: GradeSheets };
const BOOKS_FOR_TEACHER = { id: 'books', label: 'Bibliothèque et manuels', icon: 'cap', screen: () => <BookCatalog who={me('ENSEIGNANT')} kind="PROF" /> };
const TT_CHANGES = { id: 'tt-changes', label: 'Changements d\'emploi du temps', icon: 'clock', screen: TimetableChanges };
const HOURS = { id: 'hours', label: 'Heures et absences des profs', icon: 'clock', screen: TeachingHours };
const RESOURCES = { id: 'resources', label: 'Ressources et idées', icon: 'pen', screen: InternalResources };
const MOCK_EXAMS = { id: 'mock-exams', label: 'Examens blancs', icon: 'cap', screen: MockExamsModule, feature: 'examens-blancs' };
const CARE = { id: 'care', label: 'Soins', icon: 'care', screen: CareModule, feature: 'soins' };
const INVENTORY = { id: 'inventory', label: 'Inventaire du matériel', icon: 'box', screen: InventoryModule, feature: 'inventaire' };
const AGENDA = { id: 'agenda', label: 'Agendas', icon: 'calendar', screen: AgendaModule };
const NEWS = { id: 'news', label: 'Annonces', icon: 'megaphone', screen: AnnouncementsModule };
const SCHOOL_LIFE = { id: 'school-life', label: 'Vie de l\'école', icon: 'sparkles', screen: SchoolLifeModule, feature: 'vie-ecole' };
const STUDENT_LIST = { id: 'students-list', label: 'Liste des élèves', icon: 'users', screen: StudentList };
const SIGNATURES = { id: 'signatures', label: 'Documents à signer', icon: 'pen', screen: SignaturesModule };
const FOLLOW_UP = { id: 'followup', label: 'Autorisations, stages et orientation', icon: 'pen', screen: FollowUpModule };
const ACCOUNTING = { id: 'accounting', label: 'Caisse et comptabilité', icon: 'wallet', screen: AccountingModule };
const ELEVES = { id: 'eleves', label: 'Élèves', icon: 'users', screen: InscriptionsModule }; // liste, inscriptions, dossier (fiche, fil, suivi)
const TIMETABLE = { id: 'timetable', label: 'Emplois du temps', icon: 'clock', screen: TimetableHub }; // grille + changements de cours
const TIMETABLE_RO = { id: 'timetable', label: 'Emplois du temps', icon: 'clock', screen: (p) => <TimetableView {...p} /> }; // consultation (CPE)
const STUDENT_FILE = { id: 'student-file', label: 'Fil de l\'élève', icon: 'clock', screen: StudentTimeline };
const FOLLOWUPS = { id: 'student-followups', label: 'Suivis individuels', icon: 'users', screen: FollowUpsModule };
const MANDATES = { id: 'mandates', label: 'Engagements et attestations', icon: 'users', screen: MandatesAdmin };
const ACCESS = { id: 'access', label: 'Droits d\'accès', icon: 'settings', screen: (p) => <AccessRights {...p} catalogue={catalogue()} baseNavs={baseNavs()} /> };
// raccourci de menu vers un onglet d'« Absences, retards et punitions » (Colles, Objets en garde)
const vsTab = (id, label, tab) => ({ id, label, icon: tab === 'phones' ? 'box' : 'clock', screen: (p) => <VieScolaireModule {...p} initialTab={tab} /> });
const ro = (item, label) => ({ ...item, ...(label ? { label } : {}), readOnly: true }); // consultation seulement

// Menu latéral par profil : mêmes noms et même place pour une fonction partagée entre rôles.
const PROFILES = {
  DIRECTION: {
    label: 'Direction',
    title: 'Administrateur — accès complet',
    home: 'dashboard',
    nav: arrangeNav(DIRECTION_TREE, [
      { group: 'Aujourd\'hui', items: [{ id: 'dashboard', label: 'Mes décisions', icon: 'home', screen: DirectionDashboard }, SIGNATURES, FEEDBACK] },
      { group: 'Élèves', items: [ELEVES, ...(ONLINE ? [{ id: 'eleves-portail', label: 'Portail des élèves (comptes)', icon: 'cap', screen: StudentAccounts }] : []), ...(ESSAI ? [FAQ] : []), { id: 'students', label: 'Mobilité Tamatave → Tana', icon: 'swap' }] },
      { group: 'Pédagogie', items: [...(ONLINE ? [{ id: 'notes-recues', label: 'Notes reçues', icon: 'pen', screen: NotesReceived }, { id: 'my-grades', label: 'Mes notes (mes classes)', icon: 'pen', screen: MyGrades }, { id: 'relecture', label: 'Relecture des appréciations', icon: 'pen', screen: AppreciationsReview }] : []), COUNCIL, BULLETINS, MOCK_EXAMS, GRADE_SHEETS, PROGRAMS, NEW_PROGRAMS, TEACHER_GUIDE, ...OVERSIGHT, TIMETABLE, { id: 'exams', label: 'Examens & Campus France', icon: 'cap' }] },
      { group: 'Vie scolaire', items: [VIE_SCOLAIRE, CARE, HOURS, FOLLOW_UP, MANDATES] },
      { group: 'Finances', items: [ACCOUNTING] },
      { group: 'Communication', items: [MESSAGES, NEWS, SCHOOL_LIFE, AGENDA] },
      { group: 'Équipe et matériel', items: [{ id: 'staff', label: 'Gestion des agents', icon: 'users', screen: ONLINE ? StaffHub : StaffModule }, RESOURCES, INVENTORY, MANUALS, LIBRARY, BOOKING] },
      { group: 'Réglages', items: [IMPORT, { id: 'settings', label: 'Paramètres', icon: 'settings', screen: SettingsModule }, ACCESS] },
    ]),
  },
  BUREAU: {
    label: 'Secrétariat',
    title: 'Secrétariat',
    home: 'bureau',
    nav: [
      { group: 'Aujourd\'hui', items: [{ id: 'bureau', label: 'À traiter aujourd\'hui', icon: 'home', screen: BureauHome }] },
      { group: 'Accueil et caisse', items: [ACCOUNTING, { ...ELEVES, label: 'Élèves et certificats' }, SIGNATURES, CARE, MANUALS] }, // le guichet
      { group: 'Vie scolaire', items: [VIE_SCOLAIRE, HOURS, TIMETABLE, FOLLOW_UP] },
      { group: 'Notes et conseils', items: [...(ONLINE ? [{ id: 'absents-devoirs', label: 'Absents aux évaluations', icon: 'users', screen: AbsentAtTests }] : []), COUNCIL, MOCK_EXAMS, ...OVERSIGHT] }, // grilles : onglet des conseils ; bulletins : Direction seule
      { group: 'Communication', items: [MESSAGES, NEWS, SCHOOL_LIFE, AGENDA, RESOURCES] },
      { group: 'Matériel et bibliothèque', items: [LIBRARY, BOOKING, INVENTORY] },
      { group: 'Sauvegarde', items: [IMPORT] },
    ],
  },
  VIE_SCOLAIRE: {
    label: 'CPE',
    title: 'CPE — vie scolaire',
    home: 'cpe-home',
    nav: [
      { group: 'Aujourd\'hui', items: [{ id: 'cpe-home', label: 'Ma journée', icon: 'home', screen: CpeHome }, VIE_SCOLAIRE, vsTab('cpe-colles', 'Colles', 'passport'), vsTab('cpe-objets', 'Objets en garde', 'phones'), CARE, HOURS, TIMETABLE_RO, { ...TT_CHANGES, label: 'Annuler un cours aujourd\'hui' }] }, // CPE : annulation du jour seulement
      { group: 'Élèves', items: [ELEVES, ...(ONLINE ? [{ id: 'cpe-appreciations', label: 'Appréciations générales', icon: 'pen', screen: CpeAppreciations }] : [])] }, // avec la Direction et le secrétariat ; ni notes ni moyennes
      { group: 'Communication', items: [MESSAGES, NEWS, SCHOOL_LIFE, ro(AGENDA)] },
      { group: 'Ressources', items: [RESOURCES, ro(BOOKING), ro({ id: 'books-cpe', label: 'Bibliothèque et manuels', icon: 'cap', screen: () => <BookCatalog who={me('VIE_SCOLAIRE')} kind="CPE" /> }), ro(OVERSIGHT_HOMEWORK)] },
    ],
  },
  ENSEIGNANT: {
    label: 'Enseignant',
    title: 'Enseignant.e',
    home: 'teacher',
    nav: [
      // trois groupes : la journée, les évaluations, les élèves ; puis échanges et ressources
      { group: 'Ma journée', items: [
        { id: 'teacher', label: 'Ma journée', icon: 'home', screen: TeacherPortal },
        { id: 'appel', label: 'Appel', icon: 'check', screen: (p) => (featureVisible(p.settings, 'appel', 'ENSEIGNANT') ? <AttendanceModule {...p} /> : <ComingSoon title="Appel" text="L'appel en ligne est en cours de création : il arrivera avec la bascule complète sur l'ENT. Pour l'instant, l'appel se fait comme d'habitude et le pointage des heures se fait au secrétariat." />) },
        { id: 'homework', label: 'Cahier de textes', icon: 'calendar', feature: 'cahier-textes', screen: HomeworkModule },
        CLASS_TIMETABLE, AGENDA, BOOKING, { ...HOURS, label: 'Mes heures et absences' },
      ] },
      { group: 'Évaluations', items: [{ id: 'grades', label: 'Notes et appréciations', icon: 'pen', screen: GradebookModule }, MOCK_EXAMS, GRADE_SHEETS] },
      { group: 'Aide', items: [TEACHER_GUIDE, NEW_PROGRAMS] },
      { group: 'Mes élèves', items: [{ id: 'discipline', label: 'Vie de classe', icon: 'alert', screen: VieScolaireModule }, STUDENT_FILE] },
      { group: 'Échanges et ressources', items: [MESSAGES, ro(NEWS), SCHOOL_LIFE, BOOKS_FOR_TEACHER, RESOURCES] }, // annonces : lecture seule
    ],
  },
  PARENT: {
    label: 'Parent',
    title: 'Famille',
    home: 'parent',
    nav: [{ group: 'Famille', items: [{ id: 'parent', label: 'Portail parents', icon: 'users', screen: (p) => (ONLINE ? <OnlineParentPortal {...p} /> : <FamilyPortal {...p} audience="PARENT" />) }] }],
  },
  ELEVE: {
    label: 'Élève',
    title: 'Élève',
    home: 'eleve',
    nav: [{ group: 'Élève', items: [{ id: 'eleve', label: 'Portail élèves', icon: 'cap', screen: (p) => (ONLINE ? <OnlineStudentPortal {...p} /> : <OnlineStudentPortal {...p} preview={DEMO_STUDENT} />) }, ...(ESSAI ? [FAQ] : [])] }],
  },
  // Nouvelle famille, sans compte : formulaire de pré-inscription en ligne (lien sur le site, Facebook…)
  VISITEUR: {
    label: 'Nouvelle famille',
    title: 'Pré-inscription en ligne',
    home: 'public-prereg',
    nav: [{ group: 'Site de l\'école', items: [{ id: 'public-prereg', label: 'Pré-inscription en ligne', icon: 'users', screen: PublicPreregistration }] }],
  },
};

// Droits d'accès : écrans partagés réglables par la Direction (rubrique de la Direction comme groupe),
// et menus d'origine des profils du personnel. Personne du registre derrière chaque profil de démonstration.
const catalogue = () => PROFILES.DIRECTION.nav.flatMap((g) => g.items.filter((it) => it.screen && !DIRECTION_ONLY.includes(it.id)).map((it) => ({ ...it, group: g.group })));
const baseNavs = () => ({ BUREAU: PROFILES.BUREAU.nav, VIE_SCOLAIRE: PROFILES.VIE_SCOLAIRE.nav, ENSEIGNANT: PROFILES.ENSEIGNANT.nav });
const PERSON_OF = { BUREAU: 'p7', VIE_SCOLAIRE: 'p8', ENSEIGNANT: 'p1' };

// Personne connectée, par profil (démonstration)
const PERSONAS = {
  BUREAU: { name: 'Mme Hanta', short: 'Mme Hanta', detail: 'Secrétariat (accueil, caisse…) · Tamatave' },
  VIE_SCOLAIRE: { name: 'M. Be', short: 'M. Be', detail: 'CPE · Tamatave' },
  ENSEIGNANT: { name: 'Mme RANAIVO', short: 'Mme Ranaivo', detail: 'Management · SGN' },
  PARENT: { name: 'Mme RAKOTOARISOA', short: 'Mme Rakotoarisoa', detail: 'Maman d\'Aina et de Toky' },
  ELEVE: { name: 'Aina RAKOTOARISOA', short: 'Aina', detail: '1re STMG · Tamatave' },
  VISITEUR: { name: 'Visiteur', short: 'Visiteur', detail: 'Sans compte' },
};

import { tamataveOrder, tamataveMargin } from './bulletinOrderStore.js';
const STORAGE_KEY = 'ent-chateaubriand-settings-v3'; // v3 : base de compétences issue des trimestres précédents

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.dunning && saved?.tuition && saved?.calendar) return withTamataveOrder({ ...DEFAULT_SETTINGS, ...saved, grading: { ...DEFAULT_SETTINGS.grading, ...saved.grading }, competencies: saved.competencies ?? DEFAULT_SETTINGS.competencies });
  } catch { /* stockage indisponible : valeurs par défaut */ }
  return withTamataveOrder(DEFAULT_SETTINGS);
}
// Tana : même mise en page du bulletin que Tamatave (ordre des matières et marges), plus réglable à part
function withTamataveOrder(s) {
  if (activeSite() !== 'TANA') return s;
  const order = tamataveOrder(); const margin = tamataveMargin();
  if (!order.length && margin == null) return s;
  return { ...s, bulletin: { ...(s.bulletin ?? {}), ...(order.length ? { subjectOrder: order } : {}), ...(margin != null ? { marginMm: margin } : {}) } };
}

export default function App() {
  const realData0 = hasRealData();
  // professeur en ligne : les rubriques ouvertes par la Direction (appel, cahier de textes) arrivent avec « ecole »
  const [settings, setSettingsState] = useState(() => (ONLINE && loadMe()?.role === 'ENSEIGNANT' ? withSchoolFeatures(loadSettings()) : loadSettings()));
  setJustifyCalendar(settings); setSaturdayColles(Boolean(settings.discipline?.saturdayColles)); // colles du samedi : réglage de la Direction
  const setSettings = (next) => {
    setSettingsState(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* navigation privée */ }
  };
  // Direction : les rubriques des professeurs (appel, cahier de textes) partent avec « ecole »
  const featureSig = JSON.stringify(settings.features ?? {});
  React.useEffect(() => { if (ONLINE && loadMe()?.role === 'DIRECTION') syncSchoolFeatures(settings).catch(() => {}); }, [featureSig]); // eslint-disable-line react-hooks/exhaustive-deps
  // frais de scolarité sur la fiche des élèves (2 mois de retard : demande de certificat bloquée, message aux parents)
  React.useEffect(() => {
    if (!ONLINE || !['DIRECTION', 'BUREAU'].includes(loadMe()?.role) || activeSite() !== 'TMV') return;
    setTuitionLookup((v) => {
      if (!readStored(accountsKey())) return undefined; // paiements pas sur cet appareil : on ne touche à rien
      const fold = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
      const a = CASH_ACCOUNTS.find((x) => fold(x.name) === fold(`${v.lastName} ${v.firstName}`) && x.cls === v.cls);
      return a ? feesFlag(duesStatus([a], settings, today(), 'ECOLAGE')[0]) : undefined;
    });
  }, [settings]);

  // vraies données : le profil est celui de la personne de cet appareil
  const [profile, setProfile] = useState(() => (hasRealData() && loadMe()?.role) || 'DIRECTION'); // en ligne : hasRealData() est vrai
  // après un import, l'application rouvre l'écran d'import (message laissé avant le rechargement)
  const [screen, setScreen] = useState(() => { try { return JSON.parse(sessionStorage.getItem('ent-flash'))?.screen ?? 'dashboard'; } catch { return 'dashboard'; } });
  const [accountId, setAccountId] = useState('u1');
  const account = DIRECTION_ACCOUNTS.find((a) => a.id === accountId);
  // rubriques masquées par la Direction (Droits d'accès → Rubriques de l'école) : retirées du menu
  const NAV = applyAccess({ profile, person: PERSON_OF[profile], baseNav: PROFILES[profile].nav, catalogue: catalogue(), access: settings.access }).map((g) => ({ ...g, items: g.items.filter((it) => featureVisible(settings, it.feature, profile)) })).filter((g) => g.items.length);
  // En ligne, pour le personnel (hors Direction) : les rubriques pas encore ouvertes restent visibles mais
  // affichent « Fonction en cours de création » (leurs données ne sont pas encore partagées en ligne).
  // secrétariat et vie scolaire : leurs données sont partagées en ligne (online/shared.js) ; restent à venir les
  // rubriques qui dépendent des professeurs ou des familles (messages, cahiers de textes, suivi des professeurs)
  // Tana : pas encore d'élèves en ligne (comptes élèves cachés)
  const tanaLater = (it) => activeSite() === 'TANA' && TANA_LATER.includes(it.id);
  // appel, cahier de textes : ouverts aux professeurs quand la Direction les rend visibles (mises à jour 250, 260)
  const notYet = (it) => tanaLater(it) || ONLINE && profile !== 'DIRECTION' && it.id !== PROFILES[profile].home && !ONLINE_READY.includes(it.id)
    && !(it.id === 'appel' && featureVisible(settings, 'appel', profile)) && !(it.id === 'homework' && profile === 'ENSEIGNANT' && featureVisible(settings, 'cahier-textes', profile))
    && (['BUREAU', 'VIE_SCOLAIRE'].includes(profile) ? STAFF_LATER.includes(it.id) : profile === 'ENSEIGNANT' ? !TEACHER_READY.includes(it.id) : true);
  // rubriques pas encore ouvertes : masquées du menu (plutôt qu'un écran vide « en cours de création »)
  const NAV_SHOWN = NAV.map((g) => ({ ...g, items: g.items.filter((it) => !notYet(it)) })).filter((g) => g.items.length);
  // menu court : rubriques regroupées (onglets en haut de l'écran) ; les écrans eux-mêmes ne changent pas
  const MENU = buildMenu(MENU_LAYOUT[profile], NAV_SHOWN);
  // écran réellement affiché (au démarrage, l'identifiant mémorisé peut être celui d'un autre profil)
  const shownId = (NAV.flatMap((g) => g.items).find((i) => i.id === screen) ?? NAV[0].items[0]).id;
  const currentHub = hubOf(MENU, shownId);
  const screenOf = (it) => (notYet(it) ? () => <ComingSoon title={it.label} text={COMING_TEXT[it.id] ?? COMING_TEXT.default} /> : it.screen);
  const Current = screenOf(NAV.flatMap((g) => g.items).find((i) => i.id === screen) ?? NAV[0].items[0]);
  const switchProfile = (p) => { setProfile(p); setScreen(PROFILES[p].home); };

  const myself = realData0 || ONLINE ? loadMe() : null;
  const persona = myself ? { name: myself.name, short: myself.name, detail: (activeSite() === 'TANA' && myself.title) || (ROLES.find(([k]) => k === myself.role)?.[1] ?? '') }
    : profile === 'DIRECTION' ? { name: account.name, detail: account.email } : PERSONAS[profile];

  // Poste resté ouvert la nuit : à minuit, l'application repart sur le nouveau jour (dates, caisse du jour,
  // mois de paie) — sauf si des saisies n'ont pas encore été envoyées (nouvel essai 5 minutes plus tard)
  useEffect(() => {
    if (!realData0) return undefined;
    let t;
    const tick = () => { if (ONLINE && (sharedPending() || hasPending())) { t = setTimeout(tick, 300000); return; } window.location.reload(); };
    const n = new Date();
    t = setTimeout(tick, new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 30) - n);
    return () => clearTimeout(t);
  }, []);
  // Ambiance retenue par l'établissement : Océan (dégradé bleu)
  const theme = 'ocean';
  useEffect(() => { document.documentElement.dataset.theme = theme; }, []);
  // Site affiché : la Direction passe de Tamatave à Tana (chaque site a ses propres données, cf. site.js) ;
  // l'Économe et le BVS de Tana restent sur Tana, le reste de l'équipe sur Tamatave
  const site = activeSite() === 'TANA' ? 'TNR' : 'TMV';
  const canSwitch = profile === 'DIRECTION' && allowedSites().length > 1;

  // Protection d'écran : seulement sur les pages qui contiennent le travail propre à l'école (mode d'emploi, documents
  // internes, programmes et progressions), pour les profils autres que Direction et Bureau ; jamais sur le site d'essai
  const [protection, setProtection] = useState(true);
  const protectedProfile = protection && !ESSAI && !['DIRECTION', 'BUREAU'].includes(profile) && GUARDED_SCREENS.has(shownId);
  const hidden = useScreenGuard(protectedProfile);
  const online = useOnline();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [purged] = useState(purgeExpired); // données réelles expirées : effacées au chargement
  const realData = hasRealData();
  const quickRef = useRef(null); const bellRef = useRef(null); const accountRef = useRef(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const [navSeq, setNavSeq] = useState(0); // chaque navigation recharge l'écran (une recherche peut viser l'écran déjà ouvert)
  const [largeText, setLargeText] = useState(loadLargeText);
  useEffect(() => { applyLargeText(largeText); }, [largeText]);
  const [favorites, setFavorites] = useState(() => loadFavorites(profile));
  useEffect(() => { setFavorites(loadFavorites(profile)); }, [profile]);
  // bandeau « nouveau menu » : jusqu'au 20 décembre 2026, tant qu'il n'a pas été fermé sur cet appareil
  const [menuNote, setMenuNote] = useState(() => { try { return today() <= '2026-12-20' && !localStorage.getItem('ent-menu-court-vu'); } catch { return false; } });
  const [tick, setTick] = useState(0); // recalcul des notifications après « J'ai vu »
  // anciens écrans regroupés dans « Élèves » : on y arrive avec la même intention (élève, onglet)
  const ALIASES = { enrol: 'eleves', 'students-list': 'eleves', 'student-followups': 'eleves', 'student-file': 'eleves' };
  const lastTab = (hubId) => { try { return JSON.parse(sessionStorage.getItem('ent-onglets') ?? '{}')[hubId]; } catch { return undefined; } };
  const rememberTab = (hubId, id) => { try { sessionStorage.setItem('ent-onglets', JSON.stringify({ ...JSON.parse(sessionStorage.getItem('ent-onglets') ?? '{}'), [hubId]: id })); } catch { /* indisponible */ } };
  const openItem = (item) => (item.tabs ? goTo(item.tabs.some((t) => t.id === lastTab(item.hub)) ? lastTab(item.hub) : item.tabs[0].id) : goTo(item.id));
  const goTo = (raw) => { const id = NAV.some((g) => g.items.some((i) => i.id === raw)) ? raw : (ALIASES[raw] ?? raw); setScreen(id); setNavSeq((n) => n + 1); setMobileOpen(false); setBellOpen(false); setQuickOpen(false); setTick((t) => t + 1); };
  const staffProfile = !['PARENT', 'ELEVE', 'VISITEUR'].includes(profile);
  // trimestre choisi en haut de l'écran : les écrans se rechargent dessus
  const [termId, setTermIdState] = useState(TERM.id);
  useEffect(() => onTermChange((t) => setTermIdState(t.id)), []);
  const notes = staffProfile ? notificationsFor(profile, { account }) : { urgent: [], todo: [], info: [] };
  const counts = countsByScreen(notes.todo);
  // pastille de la cloche : seulement ce qui n'a pas encore été vu (les « à faire » restent dans la liste tant
  // qu'ils ne sont pas faits, mais ne rallument la pastille que s'ils changent : nouveau nombre, nouvel élément)
  const SEEN_KEY = `ent-cloche-vue-${profile}`;
  const seenKey = (n) => `${n.id}:${n.count ?? ''}`;
  const seen = (() => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]')); } catch { return new Set(); } })();
  const unseen = [...notes.urgent, ...notes.todo].filter((n) => !seen.has(seenKey(n)));
  const unseenUrgent = notes.urgent.filter((n) => !seen.has(seenKey(n))).length;
  const markSeen = () => { try { localStorage.setItem(SEEN_KEY, JSON.stringify([...notes.urgent, ...notes.todo].map(seenKey))); } catch { /* rien */ } setTick((t) => t + 1); };
  const bellCount = notes.urgent.length + notes.todo.length;
  const { ambiance, animations } = useAmbiance(settings); // classe de palette posée sur <html>
  const currentItem = NAV.flatMap((g) => g.items).find((i) => i.id === screen);
  const activeGroup = MENU.find((g) => g.items.some((i) => i.id === shownId || i.tabs?.some((t) => t.id === shownId)))?.group;
  const screenLabel = currentItem?.label ?? screen;
  void tick;

  // Titre de l'onglet = écran affiché (repère pour les lecteurs d'écran et l'historique)
  useEffect(() => { document.title = `${screenLabel} — ENT Chateaubriand`; }, [screenLabel]);
  // Échap ferme le menu ouvert et rend le focus à son bouton
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (quickOpen) { setQuickOpen(false); quickRef.current?.focus(); }
      if (bellOpen) { setBellOpen(false); bellRef.current?.focus(); }
      if (accountOpen) { setAccountOpen(false); accountRef.current?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [quickOpen, bellOpen, accountOpen]);
  const wipe = async () => {
    if (!(await askConfirm('Effacer de cet ordinateur toutes les données de l\'ENT (import, fiches, saisies) ? Les réglages sont gardés.'))) return;
    wipeLocalData(); window.location.reload();
  };

  const navItem = (item, fav = false) => {
    const enabled = Boolean(item.screen);
    const active = item.id === shownId || Boolean(item.tabs?.some((t) => t.id === shownId));
    const n = item.tabs ? item.tabs.reduce((t, x) => t + (counts[x.id] ?? 0), 0) : counts[item.id];
    const pinned = favorites.includes(item.id);
    return (
      <div key={`${fav ? 'fav-' : ''}${item.id}`} className="group flex items-center">
        <button data-nav={fav ? `fav-${item.id}` : item.id} onClick={() => enabled && openItem(item)} disabled={!enabled} aria-current={active && !fav ? 'page' : undefined}
          title={enabled ? undefined : 'Prévu plus tard'}
          className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition
            ${active ? 'bg-navy-50 font-semibold text-navy-900' : enabled ? 'text-slate-700 hover:bg-slate-100' : 'text-slate-400'}`}>
          <Icon name={item.icon} className={`h-4 w-4 shrink-0 ${active ? 'text-navy-500' : 'text-slate-400'}`} />
          <span className="min-w-0 flex-1 leading-tight">{item.label}</span>
          {item.readOnly && <span className="rounded bg-slate-100 px-1 text-[10px] font-normal text-slate-600">consultation</span>}
          {n > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-semibold text-slate-900">{n}</span>}
          {!enabled && <span className="text-[10px] font-normal">bientôt</span>}
        </button>
        {enabled && (
          <button type="button" onClick={() => setFavorites(toggleFavorite(profile, item.id))} aria-pressed={pinned}
            aria-label={pinned ? `Retirer ${item.label} des favoris` : `Épingler ${item.label} en favori`} title={pinned ? 'Retirer des favoris' : 'Épingler en favori (5 au plus)'}
            className={`ml-0.5 shrink-0 rounded p-1 text-[13px] leading-none ${pinned ? 'text-amber-500' : 'text-slate-300 opacity-0 hover:text-amber-500 focus:opacity-100 group-hover:opacity-100'}`}>★</button>
        )}
      </div>
    );
  };
  const favItems = favorites.map((id) => [...MENU.flatMap((g) => g.items), ...NAV_SHOWN.flatMap((g) => g.items)].find((i) => i.id === id && i.screen)).filter(Boolean);
  const sidebar = (
    <div className="space-y-3">
      {favItems.length > 0 && (
        <div>
          <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-amber-700">★ Favoris</p>
          <div className="space-y-0.5">{favItems.map((it) => navItem(it, true))}</div>
        </div>
      )}
      {MENU.map((g) => {
        const isOpen = !(collapsed[g.group] ?? false) || g.group === activeGroup;
        const n = g.items.reduce((t, it) => t + (it.tabs ? it.tabs.reduce((u, x) => u + (counts[x.id] ?? 0), 0) : (counts[it.id] ?? 0)), 0);
        return (
          <div key={g.group}>
            <button type="button" onClick={() => setCollapsed({ ...collapsed, [g.group]: isOpen })} aria-expanded={isOpen}
              className="flex min-h-6 w-full items-center justify-between px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-600 hover:text-navy-900">
              <span>{g.group}{!isOpen && n > 0 && <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-[10px] text-slate-900">{n}</span>}</span>
              <span className={`transition ${isOpen ? '' : '-rotate-90'}`}>▾</span>
            </button>
            {isOpen && <div className="space-y-0.5">{g.items.map((it) => navItem(it))}</div>}
          </div>
        );
      })}
    </div>
  );
  if (realData && !loadMe()) return <WhoAmI />;
  const QUICK = profile === 'BUREAU' ? [['accounting', 'Encaisser'], ['vs', 'Noter une absence'], ['care', 'Enregistrer un passage (soins)'], ['enrol', 'Imprimer un certificat']] : [];

  return (
    <div className={`min-h-screen ${protectedProfile ? 'screen-guard select-none' : ''}`}
      // pages protégées : pas de sélection ni de copier-coller du texte (programmes, mode d'emploi, documents internes)
      onCopy={protectedProfile ? (e) => e.preventDefault() : undefined} onCut={protectedProfile ? (e) => e.preventDefault() : undefined}
      onContextMenu={protectedProfile ? (e) => e.preventDefault() : undefined} onClick={() => { setAccountOpen(false); setBellOpen(false); setQuickOpen(false); }}>
      {/* Bandeau du prototype : changer de profil, protection d'écran */}
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-navy-900 focus:shadow-lg">Aller au contenu</a>
      {/* en ligne : pas de bandeau du prototype (ni changement de profil, ni « données fictives ») */}
      {!ONLINE && (
      <div role="region" aria-label="Bandeau du prototype" className="print:hidden bg-slate-900 px-4 py-1.5 text-[11px] text-slate-300 lg:px-8">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="rounded-full bg-amber-400/90 px-2 py-0.5 font-semibold text-slate-900">Prototype · données fictives</span>
          <span className="flex min-w-0 flex-wrap items-center gap-1.5">Voir l'ENT en tant que
            <span className="flex max-w-[calc(100vw-2rem)] gap-0.5 overflow-x-auto rounded-full bg-white/10 p-0.5" role="tablist" aria-label="Profil">
              {Object.entries(PROFILES).map(([k, p]) => (
                <button key={k} role="tab" data-nav={`profil-${k}`} aria-selected={profile === k} onClick={() => switchProfile(k)} disabled={realData && profile !== k}
                  className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 font-medium ${profile === k ? 'bg-white text-slate-900' : 'text-white hover:bg-white/10'}`}>{p.label}</button>
              ))}
            </span>
          </span>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={protection} onChange={(e) => setProtection(e.target.checked)} />Protection d'écran et anti-copie (mode d'emploi, documents internes, programmes ; sauf Direction et Secrétariat)</label>
          {realData && <span className="flex items-center gap-2 text-amber-200">Données réelles sur cet ordinateur : changement de profil bloqué, effacement automatique après {REAL_DATA_IDLE_DAYS} jours sans utilisation.
            <button type="button" onClick={wipe} className="rounded-full bg-amber-400 px-2.5 py-0.5 font-semibold text-slate-900">Effacer maintenant</button></span>}
          {purged && <span role="status" className="text-emerald-300">Données inutilisées depuis plus de {REAL_DATA_IDLE_DAYS} jours effacées de cet ordinateur.</span>}
        </div>
      </div>
      )}

      {/* Barre du haut : logo, site, action rapide, notifications, compte */}
      <header className="amb-topbar print:hidden sticky top-0 z-30 shadow-[0_8px_24px_-16px_rgb(0_51_102/0.6)]"
        style={{ background: 'var(--topbar)', color: 'var(--topbar-fg)' }}>
        <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-1 px-2 sm:gap-3 sm:px-4 lg:px-8">
          {staffProfile && (
            <button className="rounded-full p-2 hover:bg-white/10 lg:hidden" aria-label="Menu" aria-expanded={mobileOpen} onClick={(e) => { e.stopPropagation(); setMobileOpen(!mobileOpen); }}>
              <Icon name="menu" className="h-6 w-6" />
            </button>
          )}
          <button className={`${staffProfile ? "max-[389px]:hidden " : ""}flex shrink-0 items-center gap-2.5`} onClick={() => goTo(PROFILES[profile].home)} aria-label="Accueil">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1 shadow-sm"><img src={pillar} alt="" className="h-full" /></span>
            <span className="hidden text-left leading-tight sm:block">
              <span className="block font-display text-[15px] font-semibold tracking-wide">Lycée Chateaubriand</span>
              {profile !== 'ENSEIGNANT' && <span className="block text-[11px]" style={{ color: 'var(--topbar-muted)' }}>{(activeSite() === 'TANA' && myself?.title) || PROFILES[profile].title}</span>}
            </span>
          </button>
          {staffProfile && (
            <select value={site} onChange={(e) => switchSite(e.target.value === 'TNR' ? 'TANA' : 'TMV')} aria-label="Site" onClick={(e) => e.stopPropagation()} disabled={!canSwitch}
              className="min-w-[4.5rem] max-w-[6.5rem] shrink max-[389px]:w-[4.5rem] rounded-full border-0 bg-white/15 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-100 sm:ml-2 sm:max-w-none sm:px-3">
              <option value="TMV" className="text-slate-900">Tamatave</option>
              <option value="TNR" className="text-slate-900">Tana</option>
            </select>
          )}

          <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-2">
            <SavedBadge />{staffProfile && profile !== 'ENSEIGNANT' && <TermSwitch />}{ONLINE && !['ELEVE', 'PARENT', 'FAMILLE', 'DIRECTION'].includes(profile) && <IdleGuard />}{ONLINE && profile === 'DIRECTION' && activeSite() === 'TMV' && <RosterAutoSync />}{ONLINE && ['DIRECTION', 'BUREAU'].includes(profile) && <CertRequestsWatch />}{!['ELEVE', 'PARENT', 'FAMILLE', 'ENSEIGNANT'].includes(profile) && <ParentsAutoNotify />}
            {staffProfile && <GlobalSearch profile={profile} nav={NAV_SHOWN} go={goTo} />}
            {QUICK.length > 0 && (
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <button ref={quickRef} onClick={() => { setQuickOpen(!quickOpen); setBellOpen(false); }} aria-expanded={quickOpen}
                  aria-label="Action rapide" className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-navy-900 shadow-sm hover:bg-navy-50"><span aria-hidden="true">＋</span><span className="hidden sm:inline">Action rapide</span></button>
                {quickOpen && (
                  <div className="absolute right-0 top-full z-40 mt-2 w-64 rounded-2xl bg-white p-2 text-slate-800 shadow-2xl ring-1 ring-slate-200">
                    {QUICK.map(([id, label]) => <button key={id} onClick={() => goTo(id)} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100">{label}</button>)}
                  </div>
                )}
              </div>
            )}
            {staffProfile && (
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <button ref={bellRef} onClick={() => { if (!bellOpen) markSeen(); setBellOpen(!bellOpen); setQuickOpen(false); }} aria-expanded={bellOpen} aria-label={`Notifications : ${notes.urgent.length} urgentes, ${notes.todo.length} à faire`}
                  className="relative flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25">
                  <Icon name="bell" className="h-[18px] w-[18px]" />
                  {unseen.length > 0 && <span className={`absolute -right-1 -top-1 rounded-full px-1.5 text-[10px] font-bold ${unseenUrgent ? 'bg-red-600 text-white' : 'bg-amber-400 text-slate-900'}`}>{unseen.length}</span>}
                </button>
                {bellOpen && (
                  <div className="absolute right-0 top-full z-40 mt-2 w-[22rem] rounded-2xl bg-white p-3 text-sm text-slate-800 shadow-2xl ring-1 ring-slate-200">
                    {[['URGENT', notes.urgent, 'text-red-700'], ['À FAIRE', notes.todo, 'text-amber-700'], ['INFORMATIONS', notes.info, 'text-navy-700']].map(([title, list, tone]) => list.length > 0 && (
                      <div key={title} className="mb-2">
                        <p className={`px-1 pb-1 text-[11px] font-bold tracking-wide ${tone}`}>{title}</p>
                        {list.map((n) => <button key={n.id} onClick={() => goTo(n.to)} className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-slate-100">{n.text}</button>)}
                      </div>
                    ))}
                    {!bellCount && !notes.info.length && <p className="p-2 text-slate-600">Rien de nouveau ✓</p>}
                  </div>
                )}
              </div>
            )}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button ref={accountRef} onClick={() => { setAccountOpen(!accountOpen); setBellOpen(false); }} aria-expanded={accountOpen} className="flex items-center gap-2 rounded-full py-1 pl-1 pr-1 hover:bg-white/10 xl:pr-3" aria-label="Mon compte">
                <Avatar name={persona.name} className="h-8 w-8 text-[11px] ring-2 ring-white/60" />
                <span className="hidden text-left text-xs leading-tight xl:block"><span className="block font-semibold">{persona.short ?? persona.name}</span><span style={{ color: 'var(--topbar-muted)' }}>{persona.detail}</span></span>
              </button>
              {accountOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl bg-white p-4 text-sm text-slate-700 shadow-2xl ring-1 ring-slate-200">
                  <p className="font-semibold text-slate-900">{persona.name}</p>
                  <p className="text-xs text-slate-600">{persona.detail}</p>
                  {profile === 'DIRECTION' && (
                    <label className="mt-3 block text-xs text-slate-600">Compte Direction (droits identiques)
                      <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-sm">
                        {DIRECTION_ACCOUNTS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    </label>
                  )}
                  {ONLINE && (myself?.profiles?.length ?? 0) > 1 && (
                    <div className="mt-3">
                      <p className="text-xs text-slate-600">Mon espace (vous avez plusieurs rôles)</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">{myself.profiles.filter((k) => PROFILES[k]).map((k) => (
                        <button key={k} type="button" aria-pressed={profile === k} disabled={profile === k}
                          onClick={() => { try { localStorage.setItem(espaceKey(myself.id), k); } catch { /* rien */ } window.location.reload(); }}
                          className={`rounded-full px-3 py-1 text-sm font-medium ${profile === k ? 'bg-navy-700 text-white' : 'border border-slate-300 text-slate-800 hover:bg-slate-50'}`}>{k === 'ENSEIGNANT' ? 'Professeur' : PROFILES[k].label}</button>
                      ))}</div>
                    </div>
                  )}
                  <label className="mt-3 flex items-center gap-2 text-sm text-slate-800"><input type="checkbox" checked={largeText} onChange={(e) => setLargeText(e.target.checked)} className="h-5 w-5" />Texte agrandi (sur cet appareil)</label>
                  {ONLINE ? <button type="button" onClick={() => { signOutAndWipe(askConfirm); }} className="mt-3 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-left text-sm text-slate-800 hover:bg-slate-50">Se déconnecter</button>
                    : realData && <button type="button" onClick={async () => { if ((await askConfirm('Changer la personne qui utilise cet appareil ? Les saisies déjà faites restent signées de leur auteur.'))) { forgetMe(); window.location.reload(); } }} className="mt-3 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-left text-sm text-slate-800 hover:bg-slate-50">Changer d'utilisateur de cet appareil</button>}
                  {/* Direction seule : vider cet ordinateur (import, fiches) ; jamais chez un professeur (notes en attente d'envoi) ni chez un élève */}
                  {profile === 'DIRECTION' && <button type="button" onClick={wipe} className="mt-3 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-left text-sm text-red-700 hover:bg-red-50">Effacer les données de cet ordinateur</button>}
                  {profile !== 'VISITEUR' && <div className="mt-3 border-t border-slate-100 pt-2"><FeedbackButton variant="menu" profile={profile} who={persona.detail ?? persona.name} screen={screenLabel} /></div>}
                  <p className="mt-3 text-xs text-slate-600">{ONLINE ? <>Connecté·e avec l'identifiant <strong className="font-mono">{myself?.login ?? '—'}</strong> · le même sur ordinateur et téléphone</> : 'Démonstration · données fictives'}</p>
                </div>
              )}
            </div>
          </div>
        </div>
        {mobileOpen && staffProfile && (
          <nav aria-label="Navigation principale (mobile)" className="max-h-[75vh] overflow-y-auto border-t border-white/10 bg-white px-3 py-3 text-slate-800 lg:hidden" onClick={(e) => e.stopPropagation()}>
            {sidebar}
          </nav>
        )}
      </header>
      {/* Ambiance du moment : bande + « Le saviez-vous ? » (le portail familles a la sienne), effet bref et discret */}
      {staffProfile && <AmbianceBand key={ambiance?.id ?? 'aucune'} ambiance={ambiance} />}
      <AmbianceEffects ambiance={ambiance} enabled={animations} />

      {!online && (
        <p role="status" className="bg-amber-100 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
          Hors connexion : consultation et saisies courantes possibles, envoyées au retour du réseau. La caisse attend la connexion.
        </p>
      )}
      <div className="mx-auto flex w-full max-w-[1500px] gap-6 px-4 py-6 lg:px-8">
        {staffProfile && (
          <aside className="print:hidden sticky top-24 hidden max-h-[calc(100vh-7rem)] w-64 shrink-0 self-start overflow-y-auto rounded-2xl bg-white/80 p-3 shadow-soft lg:block">
            <nav aria-label="Navigation principale">{sidebar}</nav>
          </aside>
        )}
        <main id="contenu" tabIndex={-1} className={`min-w-0 flex-1 focus:outline-none ${profile === 'ENSEIGNANT' ? 'pb-20 sm:pb-0' : ''}`}>
          {notes.urgent.length > 0 && (
            <div role="alert" className="print:hidden mb-4 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900 sm:gap-3 sm:px-4 sm:py-3">
              <span className="shrink-0 font-bold">⚠<span className="hidden sm:inline"> Urgent</span></span>
              {/* une seule ligne sur téléphone ; le détail est dans « Voir » */}
              <span className="min-w-0 flex-1 truncate sm:whitespace-normal">{notes.urgent.map((u) => u.text).join(' · ')}</span>
              <button onClick={() => goTo(notes.urgent[0].to)} className="shrink-0 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white">Voir</button>
              <button onClick={() => { markSeen(notes.urgent.map((u) => u.id)); setTick((t) => t + 1); }} className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold text-red-800 ring-1 ring-red-300">J'ai vu</button>
            </div>
          )}
          {staffProfile && menuNote && (
            <div role="status" className="print:hidden mb-4 hidden flex-wrap items-center gap-2 rounded-2xl bg-navy-50 px-4 py-3 text-sm text-navy-900 sm:flex">
              <span className="min-w-0 flex-1"><strong>Nouveau menu, plus court :</strong> les écrans sont regroupés par rubrique, avec des onglets en haut de l'écran. Rien n'a disparu : tapez l'ancien nom dans <strong>Rechercher</strong> (Ctrl K) pour le retrouver.</span>
              <button type="button" onClick={() => { try { localStorage.setItem('ent-menu-court-vu', '1'); } catch { /* indisponible */ } rememberPref('ent-menu-court-vu'); setMenuNote(false); }} className="shrink-0 rounded-lg px-3 py-1 text-xs font-semibold ring-1 ring-navy-200">J'ai compris</button>
            </div>
          )}
          {currentHub && (
            // téléphone : une seule ligne qui défile (le contenu commence plus haut) ; ordinateur : sur plusieurs lignes
            <div role="tablist" aria-label={currentHub.label} className="print:hidden -mx-4 mb-4 flex gap-2 overflow-x-auto border-b border-slate-200 px-4 pb-3 [scrollbar-width:none] sm:mx-0 sm:mb-5 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-4">
              {currentHub.tabs.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={t.id === shownId} data-nav={`rubrique-${t.id}`}
                  ref={t.id === shownId ? (el) => { const row = el?.parentElement; if (row && row.scrollWidth > row.clientWidth && (el.offsetLeft < row.scrollLeft || el.offsetLeft + el.offsetWidth > row.scrollLeft + row.clientWidth)) row.scrollLeft = el.offsetLeft - 16; } : undefined}
                  onClick={() => { rememberTab(currentHub.hub, t.id); goTo(t.id); }}
                  className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-[15px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-navy-400 ${t.id === shownId ? 'bg-navy-500 text-white shadow-sm' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-navy-50 hover:text-navy-900'}`}>
                  {t.label}{counts[t.id] > 0 && <span className="ml-2 rounded-full bg-amber-400 px-1.5 text-[11px] font-semibold text-slate-900">{counts[t.id]}</span>}
                </button>
              ))}
            </div>
          )}
          {currentItem?.readOnly && <p className="mb-3 inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">Consultation seulement</p>}
          <div className={currentHub ? 'hub-screen' : undefined}>
          <ReadOnlyGuard key={`${profile}-${screen}-guard`} active={!!currentItem?.readOnly}>
          {profile === 'ENSEIGNANT'
            ? <TermsGate viewer="ENSEIGNANT" account={ONLINE ? (loadMe()?.id ?? 'prof') : 'mme-ranaivo'}><ScreenBoundary key={`b-${profile}-${screen}-${navSeq}-${termId}`} onHome={() => goTo(PROFILES[profile].home)}><Current key={`${profile}-${screen}-${navSeq}-${termId}`} account={account} settings={settings} onChange={setSettings} onReset={() => setSettings(DEFAULT_SETTINGS)} go={goTo} role={profile} site={site} /></ScreenBoundary></TermsGate>
            : <ScreenBoundary key={`b-${profile}-${screen}-${navSeq}-${termId}`} onHome={() => goTo(PROFILES[profile].home)}><Current key={`${profile}-${screen}-${navSeq}-${termId}`} account={account} settings={settings} onChange={setSettings} onReset={() => setSettings(DEFAULT_SETTINGS)} go={goTo} role={profile} site={site} ambiance={ambiance} readOnly={!!currentItem?.readOnly} /></ScreenBoundary>}
          </ReadOnlyGuard>
          </div>
        </main>
      </div>
      {profile === 'ENSEIGNANT' && (
        // téléphone : les cinq écrans du quotidien en bas, à portée de pouce
        <nav aria-label="Raccourcis enseignant" className={`print:hidden fixed inset-x-0 bottom-0 z-40 grid ${featureVisible(settings, 'cahier-textes', profile) ? 'grid-cols-5' : 'grid-cols-4'} border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden`}>
          {[['teacher', 'Journée', 'home'], ['appel', 'Appel', 'check'], ['grades', 'Notes', 'pen'], ['homework', 'Cahier', 'calendar'], ['messages', 'Messages', 'bell']].filter(([id]) => id !== 'homework' || featureVisible(settings, 'cahier-textes', profile)).map(([id, label, icon]) => (
            <button key={id} type="button" onClick={() => goTo(id)} aria-current={screen === id ? 'page' : undefined}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${screen === id ? 'text-navy-700' : 'text-slate-600'}`}><Icon name={icon} className="h-5 w-5" />{label}</button>
          ))}
        </nav>
      )}
      {hidden && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black text-center text-sm text-slate-400" role="alert">
          Contenu masqué : les captures d'écran ne sont pas autorisées.<br />Revenez sur la page pour continuer.
        </div>
      )}
    </div>
  );
}
