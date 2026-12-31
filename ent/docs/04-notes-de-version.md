# Notes de version — ce qui change pour l'équipe

## 10 novembre 2026 — version en ligne : connexion et comptes

- **La base de l'ENT est installée en ligne** (Supabase, Europe) : structure complète, règles d'accès (un professeur ne voit que ses classes, la vie scolaire les absences sans les notes, la Direction tout ; personne sans connexion ne voit rien).
- **L'application installable demande maintenant la connexion** : identifiant + code. « Code oublié ? » envoie un lien à l'adresse du compte (sans e-mail : la Direction remet un nouveau code). À la première connexion, chacun remplace le code provisoire par le sien (8 caractères, lettres et chiffres).
- **Comptes du personnel** (Direction, Réglages) : création avec identifiant proposé (prenom.nom) et code provisoire, fiche à imprimer et remettre en main propre, « Nouveau code », désactivation au départ d'une personne.
- **En ligne, jamais d'exemples fictifs** : les écrans sont vides tant que les données ne sont pas chargées. La démonstration sur claude.ai garde ses exemples.
- Prochaine étape : élèves, classes et services chargés sur le serveur, puis appel/absences et carnet de notes partagés.

## 30 octobre 2026 (suite 4) — reprise de la caisse EduFinance

- **L'export du logiciel de caisse EduFinance** se dépose dans « Importer et sauvegarder », comme le classeur. Un compte rendu s'affiche avant toute modification : tarifs, élèves rapprochés, encaissements, dépenses et versements en banque.
- **« Reprendre la caisse »** :
  - les **tarifs réels** de chaque classe remplacent les tarifs d'exemple (inscription, réinscription, scolarité mensuelle, fascicule, location) ;
  - les frais réglés (inscription ou réinscription, fascicule, mois de scolarité payés) sont **cochés sur le compte de chaque élève**, et les impayés et relances partent de là ;
  - les encaissements rejoignent l'historique de caisse ;
  - les dépenses arrivent en Trésorerie, classées automatiquement (salaires et avances, électricité et eau, fournitures, travaux, transport…) ;
  - les versements en banque sont mis à part : ce sont des transferts, pas des dépenses.
- **Rapprochement des élèves** : par nom identique, ou très proche quand il n'y a pas d'ambiguïté. Les élèves non reconnus sont listés : on corrige le classeur, on le réimporte et on reprend la caisse. Rien n'est compté deux fois.
- Nouvelle catégorie de dépense : « Salaires et avances ».

## 30 octobre 2026 (suite 3) — corrections de l'audit (UX, accessibilité, SEO, qualité)

- **Vraie date du jour** avec les vraies données (la démonstration reste au mardi 13 octobre). Appels oubliés, retards de paiement, délais de justification, semaine des réservations et agenda partent d'aujourd'hui. Après un import, l'application se recharge d'elle-même et rouvre l'écran d'import avec le compte rendu.
- **« Qui utilise cet appareil ? »** à la première ouverture avec les vraies données : fonction et nom (liste des professeurs importés proposée). Les saisies, accueils (« Bonjour … »), journaux et reçus portent ce nom au lieu des personnes fictives. « Changer d'utilisateur de cet appareil » dans le menu du compte.
- **Plus d'effacement au bout de 12 h** : les données de l'appareil ne s'effacent qu'après **30 jours sans utilisation** (chaque ouverture repousse l'échéance). Les tarifs, articles et réductions ne sont jamais effacés. « Effacer les données de cet ordinateur » reste disponible.
- **Fenêtres de l'application** à la place des fenêtres grises du navigateur (24 confirmations, saisies de motif et alertes) : lisibles sur téléphone, bouton rouge pour les suppressions, Entrée pour valider, Échap pour annuler.
- **Téléphone et tablette** : boutons, onglets et champs d'au moins 40 px de haut ; cases à cocher agrandies ; petites mentions jamais sous 12 px à l'écran.
- **Contraste** : pastilles orange en texte foncé (0 texte sous le seuil sur 13 312 vérifiés).
- **Accessibilité** : un seul titre principal par écran (écrans imbriqués ramenés au niveau 2), 13 champs nommés pour les lecteurs d'écran, Échap ferme la saisie express.
- **Deux onglets ouverts** : une saisie faite dans un onglet est reprise dans l'autre, sans écrasement.
- **Moteurs de recherche** : l'application n'est jamais indexée (`noindex`) ; méta-description ajoutée.

## 30 octobre 2026 (suite 2) — motifs d'absence, saisie express, écrans de la CPE

- **Motifs d'absence légitimes** (service-public.fr) pour les familles et la vie scolaire : maladie (de l'élève, ou d'un proche s'il est contagieux), réunion de famille (mariage, enterrement…), accident de transport, déplacement avec la famille hors vacances, et « Autre » à préciser (la vie scolaire décide). Chaque motif s'explique sous les boutons.
- **Absence de 3 jours ou plus d'affilée** (les week-ends ne coupent pas la suite) : la photo du justificatif devient obligatoire (certificat médical pour une maladie) ; la vie scolaire voit l'avertissement au moment de justifier.
- **Saisie express des professeurs** : Appel, Réservation et Confiscation. Appel et Réservation ouvrent directement l'écran.
- **Confiscation** : les deux rangées de boutons ont un titre : « 1. Quel objet est confisqué ? » puis « 2. Pourquoi ? (motif) ». Même chose pour les autres saisies (créneau, motif de soins, suite).
- **CPE** : « Colles » et « Objets en garde » s'ouvrent seuls, avec leur titre, sans répéter les chiffres et les onglets d'« Absences, retards et punitions ».
- Base de données : motifs des justifications mis à jour.

## 30 octobre 2026 (suite) — tout est enregistré, corrections possibles, bonus / malus

- **Chaque saisie est enregistrée, pour tous les profils** : caisse (encaissements, reçus, clôtures, journal, dépenses, fournisseurs, salaires, taux), tarifs, articles et réductions, personnel, cahier de textes, punitions et sanctions, agenda, réservations, messages (photos comprises), documents et pièces demandées, autorisations des familles, stages, poursuite d'études des Terminales, relances d'impayés, passage au conseil, rappels du CDI. On retrouve tout en revenant sur l'écran ou après un rechargement.
- **Si le navigateur refuse l'enregistrement** (aperçu intégré, navigation privée, mémoire pleine), les saisies restent en mémoire pendant la visite.
- **Corriger plutôt que recommencer** :
  - carnet de notes : « Modifier » ou « Supprimer » un devoir (ses notes sont gardées à la modification) ;
  - cahier de textes : « Modifier » ou « Supprimer » une séance ;
  - punitions et sanctions : « Corriger » (le parent est prévenu de la correction) ou « Annuler la mesure » avec un motif ; la mesure annulée reste au journal mais ne compte plus ailleurs ; possible pour l'auteur, la CPE et la Direction ;
  - réservations : « Mes réservations » avec « Annuler ».
- **Bonus / malus des professeurs** : une colonne dans le carnet de notes, par demi-point, au plus ± 2 points sur la moyenne de la matière, avec un motif obligatoire (participation, travail personnel…). La moyenne ajustée reste entre 0 et 20 ; elle passe dans les grilles, le conseil et les bulletins. Le plafond se règle dans les paramètres (notation).
- **Base de données** : table des bonus / malus, mesures corrigées ou annulées avec motif (test T67).
- **Retour aux exemples** : les saisies de l'année sont effacées au premier import des vraies données ; les tarifs, articles et réductions sont gardés.

## 30 octobre 2026 — carnet de notes enregistré

- **Les notes des professeurs sont enregistrées à chaque saisie** : devoirs, notes, remarques, compétences, appréciations et validation. Avant, elles disparaissaient en changeant d'écran ou en rechargeant la page. On remplit donc au fil du trimestre, devoir après devoir, et on valide les notes du trimestre à la fin (avant la date d'arrêt).
- Un message sous le titre confirme l'enregistrement, ou prévient si le navigateur le refuse (navigation privée, mémoire pleine).
- Les grilles de notes, le conseil de classe et les bulletins reprennent ces notes enregistrées.
- Avec les vraies données, le carnet part vide (plus de devoirs fictifs) et s'efface avec « Revenir aux données fictives ».

## 26 octobre 2026 (suite) — reprise des paiements déjà reçus

- **Onglet « 7 Paiements » du modèle enfin lu** : une ligne par paiement (élève, article, montant, date, mode, n° de reçu, payé par). Les frais correspondants sont marqués réglés sur le compte de l'élève, et le paiement rejoint l'historique de la caisse. Plusieurs frais sur une même ligne sont compris : « Frais de scolarité septembre et octobre », « Réinscription et fascicule ».
- **Lignes à corriger** : élève absent de l'onglet 1, article non reconnu, mois de scolarité manquant, montant ou date illisible. Chaque ligne est signalée avec la raison et n'est pas reprise ; on corrige le fichier et on réimporte (la reprise précédente est remplacée, rien n'est doublé).
- **Avec les vraies données, les chiffres financiers viennent des comptes des élèves** : impayés et relances, reste à recouvrer (accueil Direction et Trésorerie), journal des frais de scolarité. Les droits d'examen fictifs ne s'affichent plus. Le fond de caisse part de zéro : il se constate au premier comptage, à la clôture du jour.

## 26 octobre 2026 — correctif : page blanche à l'ouverture

- **Page blanche après un import** : une fois le fichier importé, l'application ne s'ouvrait plus (dans Chrome, au rechargement ou à l'ouverture suivante), car des exemples des examens blancs, des manuels et des fiches élèves se construisaient sur vos classes au lieu des classes fictives. Corrigé : elle s'ouvre normalement avec vos données.
- **Écran de secours** : si l'application ne peut pas démarrer, un message remplace la page blanche, avec un bouton « Réparer et rouvrir » qui efface les données gardées dans le navigateur.

## 25 octobre 2026 (suite 4) — les exemples fictifs disparaissent à l'import

- **Plus aucune donnée fictive dès que votre fichier est importé** : élèves et professeurs viennent du fichier ; absences, retards, punitions, passages au secrétariat, objets confisqués, caisse (reçus, clôtures, coffre), dépenses, annonces, événements, devoirs, tâches, suivis, engagements, prêts du CDI et des manuels, examens blancs, pièces demandées, stages et poursuite d'études de Terminale partent de zéro. Les tarifs, les titres de manuels, les réglages et les documents de l'école sont gardés.
- **Ce qui avait été essayé pendant la démonstration** (dans ce navigateur) est effacé au premier import réel, pour ne pas se mélanger aux vraies saisies.
- **Retour aux exemples** : Importer et sauvegarder › « Effacer et revenir aux données fictives » (avec confirmation) efface l'import et ce qui a été saisi depuis.
- Le conseil de classe reste vide tant que les enseignants n'ont pas validé de notes.

## 25 octobre 2026 (suite 3) — import des vraies données

- **Les données importées remplacent la démonstration partout** : classes et élèves de la vie scolaire, des conseils, des fiches d'orientation, des conventions et lettres, du passeport… plus seulement la liste des élèves et la caisse. Aucun rechargement nécessaire.
- **Navigateur qui refuse l'enregistrement** (aperçu intégré comme celui de claude.ai, navigation privée, mémoire pleine) : avant, l'import affichait « importés » mais rien n'était gardé. Maintenant les données restent en mémoire pendant la visite, et un avertissement explique qu'elles disparaîtront au rechargement. Pour les garder 12 heures, il faut ouvrir l'application installable dans une fenêtre normale.

## 25 octobre 2026 (suite 2)

- **Accueil Direction** : deux rangées équilibrées. En haut, « L'école sur 7 jours » et un nouveau bloc **Finances** : encaissé et dépensé ce mois, trésorerie nette, reste à recouvrer ; chaque chiffre ouvre la Trésorerie. En dessous, « À faire » et « En cours et à venir », raccourci à 6 lignes d'une ligne chacune ; le reste est dans l'agenda.
- **Bulletins des 2e et 3e trimestres** : confiés à l'élève (proposé d'abord) ou remis à un responsable, au choix à chaque remise.
- **Colles** : le mercredi après-midi seulement, l'école étant fermée le samedi. Paramètres › Établissement permet de rouvrir le samedi matin.

## 25 octobre 2026 (suite) — réponses de la Direction

- **Conventions de 3e et 2de** : mise en page refaite à l'impression ; chaque champ a sa ligne pointillée qui va jusqu'au bout, plus de pointillés coupés à la ligne.
- **1re STMG — étude de gestion** : la lettre de demande d'entretien de l'école remplace la convention d'étude de terrain. Elle est préremplie (nom, prénom, accords selon l'élève, date), une par élève ou toute la classe. L'enseignant·e référent·e en Sciences de gestion se règle dans Paramètres › Établissement.
- **Fiches d'orientation au conseil de classe** : pour la 2de et la Terminale, l'écran Conseils de classe affiche les vœux de chaque élève. L'avis du conseil se saisit en séance et la famille le voit aussitôt dans son portail ; la fiche reste imprimable pour le dossier.
- **Avertissement** : il peut être donné par tous (professeurs, CPE, secrétariat, Direction).
- **Retard** : 10 minutes, comme aujourd'hui. Le coupon papier du passeport (« > 15 min ») est à corriger.
- **Horaires** : 7h–17h, inchangés.
- **Élève souffrant** : pris en charge par la vie scolaire ou par le secrétariat. La CPE note le passage elle-même ou envoie l'élève au secrétariat ; le Doliprane reste donné par le secrétariat (ou la Direction).
- **Bulletins** : celui du 1er trimestre est remis en mains propres aux responsables ; ceux des 2e et 3e trimestres sont confiés à l'élève.

## 25 octobre 2026 — les documents de l'école dans l'ENT

**Conventions de stage** (Autorisations, stages et orientation › Stages et orientation) : le texte de vos conventions de 3e (découverte de l'entreprise et des métiers) et de 2de (observation d'un métier), articles 1 à 8, avec les signatures. L'étude de terrain de 1re STMG suit la même trame. Une convention par élève, ou toute la classe d'un coup (une par page), avec le nom et la date de naissance de chaque élève. Les stages durent 5 jours (février en 3e, avril en 2de). Nouveau dans Paramètres : l'onglet « Établissement » (adresse, cheffe d'établissement, référente des stages, semaines de stage) ; ce qui est vide s'imprime en pointillés.

**Fiches d'orientation en ligne** (nouvel onglet « Fiches d'orientation ») :
- 2de : demande des représentants légaux au 2e trimestre (voies par ordre de préférence, changement d'établissement éventuel), avis provisoire du conseil (favorable, défavorable, réservé), accusé de lecture, choix définitif au 3e trimestre, proposition du conseil (oui, non), réponse de la famille (accepte, ou refuse et demande un entretien). La fiche de réflexion personnelle est remplie par l'élève.
- Terminale : intentions post-bac de l'élève (pays, durée, voies, autres projets, démarches, trois vœux, vie professionnelle), prise de connaissance du représentant légal, avis du conseil. Les ressources (Onisep, MonProjetSup…) sont rappelées.
- Chaque étape est datée et signée par le compte ; la famille la voit dans « À faire » ; chaque fiche s'imprime.

**Passeport de vie scolaire** :
- le règlement intérieur et la charte d'usage du numérique, de l'IA et des réseaux sont ceux du passeport 2026-2027 (à accepter à la première connexion ; la charte remplace l'ancien texte « réseaux sociaux ») ;
- punitions et sanctions selon le règlement (mot sur le passeport, excuses, devoir supplémentaire, retenue du mercredi ou du samedi, exclusion ponctuelle ; blâme, mesure de responsabilisation de 20 h au plus, exclusion de 8 jours au plus, conseil de discipline) ;
- 12 coupons d'absence par an, affichés aux familles quand elles justifient ;
- régime de sortie : après la dernière heure de cours de la demi-journée, jamais entre deux cours ;
- familles : « Rendez-vous et dispenses » — à qui s'adresser, demande de rendez-vous (deux créneaux ; réponse : accord ou autre proposition), dispense d'EPS ponctuelle ou inaptitude avec certificat. Le secrétariat et la vie scolaire répondent dans Élèves › Demandes des familles.

**Base.** Rendez-vous et dispenses dans les demandes des familles, étapes des fiches d'orientation (`orientation_sheet_step`), étude de terrain de 1re STMG ; scénario T66.

## 23 octobre 2026 — revue fenêtre par fenêtre appliquée

**Accueils.** Direction et secrétariat : l'école sur 7 ou 30 jours (chaque chiffre ouvre sa liste), ce qui arrive à droite, « À faire » qui réunit décisions et tâches, puis « Ce qui s'est passé » par service. CPE : « À traiter », puis sa journée (séances à surveiller, colles avec « Je surveille », objets en garde). Enseignant : le cours en cours, les appels oubliés (« Faire maintenant »), puis « À faire ».

**Élèves.** Un seul écran : liste par classe → dossier (Fiche · Fil · Suivi). Numéros des parents cliquables.

**Pédagogie.** Une seule appréciation générale (au conseil). Examens blancs au format du relevé, épreuves « non évaluées ». Emploi du temps : aperçu sans logo ni pied de page, cours annulés barrés, liste sur téléphone. Les grilles de notes comptent maintenant les examens blancs choisis par le professeur, comme son carnet : la moyenne est la même partout.

**Administration.** Caisse en deux rangées (Quotidien / Direction et paramétrage), bouton « Encaisser » fixé en bas sur téléphone, échéancier rappelé sous les tarifs, manuels rangés après la caisse. Paramètres en 5 onglets, « Valeurs par défaut » demande confirmation. Agents : « ＋ Nouvel agent », « Sortie ». Inventaire : « Cassé » visible, le reste dans « … ». Plus de choix de site dans les réservations. Import : « Sauvegarde complète (avec photos) » ; l'emploi du temps n'est remplacé que par la Direction, après confirmation. Droits d'accès : un profil à la fois sur téléphone.

**Secrétariat et CPE.** Menu du secrétariat : « Accueil et caisse » d'abord, la sauvegarde en dernier. Saisie express de la CPE : « Envoyer au secrétariat (soins) », « Enregistrer et suivant », minutes de retard calculées depuis l'heure d'arrivée, photo de l'élève, motifs de confiscation en boutons. Soins : bloc « Au secrétariat maintenant » avec « Retour en classe ».

**Enseignant.** Menu en trois groupes et barre en bas sur téléphone (Journée, Appel, Notes, Cahier, Messages). Un seul écran d'appel. Une seule date d'arrêt des notes ; la raison s'affiche quand « Valider » est grisé. Cahier de textes : choix de la séance, « pour le » parmi les prochains cours, pièces jointes. « Mes heures » ne montre plus les heures des collègues. Vie de classe : punitions d'abord, auteur verrouillé, trois créneaux de colle proposés. « Imprimer / Excel » depuis les notes.

**Familles.** « À faire pour [enfant] » en tête (paiement, pièce, autorisations, fiche), les autres enfants signalés (« Toky : 2 points à voir »). Autorisations en boutons, la réponse attendue d'abord. Notes : moyenne indicative et « nouveau » par matière, note en une ligne, examens blancs repliés. École : le suivi de l'enfant avant les photos, bouton « J'ai lu ». Paiements : prochaine échéance, « Comment payer ? » ouvert. Fiche en 4 étapes, sans choix de site ; « Signaler un changement » depuis la fiche. Élève : devoirs à cocher, BDE en deux onglets. Boutons de 44 px.

**Communication.** Réactions (❤️ 👏 😂 😮 🎉) dans Vie de l'école. Un document (PDF) peut être joint à une annonce, pour les parents et/ou les élèves. « Avis et idées » réunit les avis sur l'ENT et la boîte à idées. Conventions imprimables : stage de 3e, stage de 2de, étude de terrain de 1re STMG (texte de base à faire relire). Documents à signer : « À signer » d'abord. Messages : filtre Familles / Équipe.

**Montée en charge.** Essai avec 150 élèves, 20 professeurs, 10 classes et 190 cours par semaine (données fictives) : 84 écrans ouverts sans erreur, 0,11 s en médiane, 0,4 s au plus (liste des élèves, bulletins). Les codes d'accès ne sont plus calculés que pour leur aperçu.

**Base.** Passage au secrétariat sans suite notée (`sent_by`, `back_in_class_at`, vue `v_care_here_now`), réactions (`school_post_reaction`), documents joints (`announcement_file`, `homework_file`). Scénario T65.

## 22 octobre 2026 (suite) — réponses de la Direction

- **Pas de professeur principal** : le message « Écrire au professeur principal » est retiré. Les familles écrivent à la vie scolaire, au secrétariat, à la Direction ou à un professeur de la classe.
- **Pas de réponse en dehors des horaires de travail** : du lundi au vendredi 7h–17h, le mercredi 7h–12h, rien les jours de vacances ni les jours fériés.
  - En écrivant, la famille voit quand son message sera lu (« votre message sera lu mercredi 14 octobre à 7h »).
  - Ce sont les mêmes horaires pour le secrétariat, la vie scolaire et la Direction (confirmé par la Direction). Ils restent un réglage de l'école.
- **Heures calmes** : de 20h à 7h, le téléphone des parents ne reçoit aucune alerte, sauf urgence (enfant à l'infirmerie…). Les autres alertes arrivent à 7h, regroupées.
- **Saisie express pour les enseignants** : un bouton « Confiscation » sur « Ma journée ». L'objet est noté remis à la vie scolaire, et la durée est décidée ensuite par la Direction ou le secrétariat.
- **Enseignement scientifique en 1re générale** : la partie physique-chimie se fait pendant une heure de physique-chimie choisie par le professeur. Elle peut changer d'une semaine à l'autre et n'a pas de créneau fixe : c'est indiqué sous l'emploi du temps.
- **Calendrier A/B** : celui du PDF de l'école fait foi. La rentrée a lieu le mardi 1er septembre, en semaine A.

## 22 octobre 2026 — parcours de chacun, emplois du temps façon école

**Emplois du temps** (présentation de l'outil de l'école)
- Trois vues, toutes imprimables en A4 paysage :
  - **par jour** : toutes les classes côte à côte, de la 6e à la Tle G ; « Imprimer la semaine » sort une page par jour ;
  - **par classe** ;
  - **par professeur**.
- Chaque matière a sa couleur, la même partout : écran, impression, portail des familles.
- Récréation et déjeuner apparaissent en bandes grises ; le mercredi après-midi est marqué « Pas cours ».
- Un cours de semaine A ou de semaine B est marqué comme tel. Deux cours au même créneau (groupes, semaines A et B) s'affichent côte à côte.
- **Calendrier A/B de l'école** :
  - la semaine de la rentrée (1er septembre) est une semaine A ;
  - l'alternance continue pendant les vacances ;
  - les vacances 2026-2027 sont reprises de ce calendrier (printemps, fin d'année, saison des pluies, automne tropical).

**Parents**
- **Justifier une absence en deux gestes** : choisir un motif, puis « Envoyer ». La photo du justificatif est facultative.
  - Le compte à rebours reste visible (« il reste 18 h »).
  - Une justification envoyée à temps attend la vie scolaire : l'absence ne devient pas « non justifiée » entre-temps.
- **Alertes sur le téléphone**, sans SMS :
  - les urgences partent tout de suite ;
  - le reste est regroupé (« 3 nouvelles notes pour Aina ») et n'est jamais envoyé entre 20h et 7h ;
  - avec le serveur, un e-mail de secours partira si l'alerte n'est pas ouverte au bout de 2 h.
- **Messages** : on écrit d'abord à un rôle (professeur principal, vie scolaire, secrétariat, Direction). Il est indiqué que la réponse arrive sous 48 h ouvrées.

**Élèves (et parents)** : la carte **Maintenant / Ensuite** montre le cours en cours et le suivant, avec la salle et le professeur.
- Elle suit l'emploi du temps de la bonne semaine (A ou B).
- Les changements du jour y apparaissent en rouge : cours annulé, déplacé ou ajouté.

**Vie scolaire**
- **Saisie express** (Retard · Absence · Confiscation · Infirmerie) :
  - sur téléphone, une barre en bas de l'écran ;
  - sur ordinateur, quatre gros boutons ;
  - on cherche l'élève par nom, prénom ou classe, puis 2 ou 3 touches suffisent.
- Un nouveau filtre **« Justifications des familles »** permet d'accepter une demande, ou de la refuser en donnant une raison, que la famille voit.
- « **Absent·e aujourd'hui** » : quand la CPE ou le secrétariat est absent, ses alertes du jour vont aussi à l'autre service.

**Enseignants** : tout part du cours. La carte du cours propose Appel · Cahier de textes · Notes, chacun ouvert directement sur la bonne classe.
- Depuis les appréciations d'un élève : « Écrire aux parents ».

**Direction et équipe**
- **Recherche universelle** : la loupe ou Ctrl+K trouve un élève, un écran ou une action (ex. « certificat », « Fitia », « encaisser »).
- **Favoris** : l'étoile à côté d'un écran l'épingle en tête du menu, 5 au plus.
- Les chiffres de l'accueil (élèves, absences, colles) mènent à la liste qui les explique.
- **Fil de l'élève** : une seule chronologie partagée par l'équipe (absences, punitions, objets, colles, infirmerie). Les soins et le journal interne ne sont pas montrés aux enseignants.
- « Changements d'emploi du temps » passe dans Pédagogie, à côté des emplois du temps.

**Pour tous**
- Les brouillons (message, cahier de textes, punition, confiscation) sont gardés sur l'appareil. Quitter la page avec un brouillon demande confirmation.
- **Texte agrandi** dans le menu du compte.

## 21 octobre 2026 — liste des enseignements

- La liste des enseignements de l'école (qui enseigne quoi, dans quelles classes) est intégrée : 31 lignes.
- Le suivi des enseignants (Direction) montre pour chacun ses matières et ses classes.
- Les cours d'Enseignement scientifique sont partagés par M. Cèdre (physique-chimie) et Mme Verveine (SVT).
- À l'import d'un emploi du temps, un encadré **Écarts avec la liste des enseignements** signale :
  - les professeurs absents de la liste ;
  - les cours dans une matière ou une classe qu'ils n'ont pas.
  Ce n'est qu'un avertissement : l'import reste possible.
- Réponses de la Direction intégrées :
  - M. Acacia a aussi les Mathématiques en 2de ;
  - Mme Violette (directrice) a les Arts plastiques en 6e, 5e et 4e ;
  - Mme Marguerite (directrice adjointe) a le Parcours d'ouverture en 3e et en 2de ;
  - Enseignement scientifique : en Terminale, une heure par professeur chaque semaine ; en 1re, la partie physique-chimie se fait pendant une heure de physique-chimie ;
  - les cours en semaine A seulement (Espagnol 6e à 4e, Parcours d'ouverture) sont voulus.
- Deux spécialités (ou deux langues) à la même heure dans une classe ne sont plus signalées : les élèves sont répartis en groupes.

## 20 octobre 2026 — retours de la Direction, page par page

**Où retrouver chaque écran (Direction)**
- Le menu a 5 rubriques : Aujourd'hui, Élèves et vie scolaire, Pédagogie, Communication, Administration.
- « Délégués et BDE » devient **Engagements et attestations** (Élèves et vie scolaire).
- « Grilles de notes » est un onglet de **Conseils de classe et grilles** (Pédagogie).
- « Importer des données » devient **Importer et sauvegarder** (Administration).
- Retirés du menu (pas encore prêts) : mobilité Tana, emploi du temps, Examens & Campus France.

**Nouveau**
- **Mes tâches du jour** (accueil Direction) : une tâche pour soi ou confiée à un membre du personnel,
  priorité haute / normale / basse, échéance facultative. La personne la voit sur son accueil et la coche ;
  la cloche rappelle les tâches du jour et en retard.
- **Sauvegarde** : « Tout exporter en Excel » (un onglet par type de données) et « Copie exacte (JSON) ».
  À faire chaque mois.
- **Signature** : déposer une photo de sa signature (signée sur papier blanc) ; signer à l'écran reste possible.

**Modifié**
- **Impression** : dans la page publiée sur claude.ai, l'impression est bloquée par le navigateur ; le
  bouton propose alors un fichier .html qui s'ouvre et lance l'impression. Dans l'application, rien ne change.
- **Liste des élèves** : trombinoscope et codes d'accès visibles à l'écran (aperçu), puis « Imprimer ».
- **Bulletins** : mise en page identique d'un trimestre à l'autre (police, marges, colonnes) ; seules les
  lignes s'allongent. Les engagements ne se cochent plus dans Bulletins : ils se saisissent et se valident
  chaque trimestre dans « Engagements et attestations ».
- **Remise en main propre** : on choisit le responsable dans la liste (mère, père…), l'élève ou « une autre
  personne » ; plus besoin de taper le nom.
- **Conseils de classe** : choix de la classe et du trimestre sur la même page. Imprimer les bulletins ne
  clôture pas le trimestre.
- **Caisse** : le quotidien d'abord, le paramétrage (classes et tarifs, articles, réductions) à la fin, avec
  « Verrouiller pour l'année ». Clôture du jour : on tape le montant compté ; le détail par billet est
  facultatif. « Autres mouvements d'espèces » ne sert plus qu'au fond de caisse, à la banque, aux
  remboursements et reversements.
- **Bibliothèque** : 4 onglets (Prêt et retour · Suivi des prêts · Jeux · Catalogue et étiquettes).
- **Import** : un seul fichier, le modèle Excel ; un onglet vide est ignoré.
- **Ambiances** : le message de la bande ne répète plus la date ni le nom.

## 20 octobre 2026 (suite) — examens blancs et projection, d'après de vrais relevés

- **Histoire-géographie et EMC séparés** (comme sur les relevés officiels) : brevet HG coef. 1,5 + EMC 0,5 ;
  1re et Terminale HG 3 + EMC 1 chacune. Totaux inchangés (bac sur 100 : 33 acquis en 1re, 67 en Terminale).
- **Modèle d'import**, onglet « 6 Notes officielles 1re » : deux colonnes « Histoire-géographie » et « EMC ».
  Un ancien fichier avec une seule colonne « Histoire-géo et EMC » reste accepté (même note pour les deux).
- **Projection au bac** : encadré « Comment se lit la projection ? » (acquis de 1re, Terminale estimée par le bac
  blanc, moyenne à obtenir pour 10 / 12 / 14).

## 20 octobre 2026 (soir) — accueils, conseils, relevés sans papier

- **Accueil Direction** : « Mes décisions » et « Mes tâches » côte à côte, en haut de page.
- **Accueil pour chaque profil** : la CPE a maintenant son accueil (« Ma journée ») : ses tâches, puis ce qui
  attend la vie scolaire (urgences, familles à prévenir, colles, relectures), et des accès rapides.
  Chez l'enseignant, les tâches passent en premier.
- **Conseils de classe** : l'écran « Grilles de notes » disparaît (Direction, secrétariat) : la grille s'imprime
  en bas du conseil, avec le choix des colonnes. Les enseignants gardent leurs grilles de classe.
- **Bulletins** : seule la Direction imprime. Le secrétariat prépare et clique « Prévenir la Direction :
  bulletins prêts » (une tâche apparaît chez la Direction).
- **Relevés d'examens blancs sans papier** : la Direction clique « Publier aux élèves et aux parents » ; chaque
  élève et ses parents voient son relevé dans Notes. En 1re : rappel que ces notes comptent déjà pour le bac
  (33 coefficients sur 100, définitives) et liste de ce qui reste à passer en Terminale. Brevet blanc : les trois
  sciences sont affichées, les deux meilleures retenues.
- **Bac STMG** : la spécialité de Terminale est « Management, sciences de gestion et numérique — mercatique ».

### Réformes vérifiées (octobre 2026)

- **Brevet, depuis la session 2026** : note sur 20. Élèves scolarisés : 60 % épreuves, 40 % contrôle continu.
  **Candidats individuels (notre cas) : seules les épreuves comptent** — cinq épreuves écrites (français,
  mathématiques, histoire-géographie-EMC avec HG 1,5 + EMC 0,5, sciences, langue vivante), coef. 2 chacune.
  Sciences officielles : deux disciplines tirées au sort parmi physique-chimie, SVT, technologie (le brevet blanc
  de l'école garde les trois, deux meilleures retenues). Le brevet n'est pas obligatoire pour entrer en seconde
  (mesure abandonnée en janvier 2025).
- **Bac, session 2027** : épreuve anticipée de mathématiques en 1re (coef. 2) ; grand oral 8 en voie générale
  (au lieu de 10), 12 en technologique (au lieu de 14) ; philosophie 8 en générale, 4 en technologique ; total
  toujours 100. C'est ce que calcule l'ENT. Date de l'épreuve de maths à confirmer avec l'académie.

## 20 octobre 2026 (suite) — droits d'accès réglables par la Direction

- **Nouvel écran « Droits d'accès »** (Direction → Administration). Pour chaque écran partagé et chaque profil
  (Secrétariat, CPE, Enseignant) : *Aucun accès* (l'écran disparaît du menu), *Consulter* (lecture seule) ou
  *Modifier*. Un encadré orange signale ce qui diffère du réglage d'origine ; un bouton rétablit l'origine.
- **Par personne (niveau d'accréditation)** : une exception pour une seule personne, en plus ou en moins de son
  profil (ex. : un surveillant qui consulte les soins). « Comme son profil » retire l'exception.
- **Consulter, c'est vraiment lire seulement** : saisies et boutons d'action désactivés ; onglets, filtres,
  recherche, Voir/Imprimer/Exporter restent possibles.
- Un écran accordé en plus apparaît dans un groupe « Accès accordés ». Paramètres, gestion des agents,
  engagements et droits d'accès restent à la Direction. « Avis du pilote » passe dans « Aujourd'hui ».
- **CPE et ressources** : la CPE avait déjà « Documents, ressources et idées » (partage compris) ; réservations,
  bibliothèque et cahiers de textes sont en consultation. La Direction peut maintenant changer chacun.
- Base : tables `screen_access_role` et `screen_access_user`, fonction `screen_level`, modification réservée à
  la Direction (scénario T59).

## 20 octobre 2026 (soir) — vie scolaire, journal de l'école, portail des familles

- **Justificatifs : 24 h au plus.** Une absence (ou un retard) se justifie dans les 24 h qui suivent son début
  (heure du créneau ; 7h00 pour une journée). Ensuite : « Non justifiée », automatiquement, sans bouton
  « Justifier ». Le délai restant est affiché à l'équipe et aux parents ; filtre « Non justifiées ».
- **Passeport de vie scolaire.** Carnet de liaison oublié : 1 h de colle pour un ancien élève ; pour un nouvel
  élève (entré cette année), 1 h au 2e oubli. Matériel, devoir, tenue d'EPS, autre : l'oubli est noté, la colle
  n'est donnée que si le professeur ou la CPE coche « Demander une heure de colle ».
- **TIG : Direction seulement** (ni professeurs, ni CPE, ni secrétariat). L'avertissement reste ouvert à tous.
- **Objets confisqués** (ancien onglet Téléphones) : téléphone, écouteurs sans fil, montre connectée, cigarette
  électronique (Puff), autre. On note à qui l'objet est remis (vie scolaire, secrétariat, Direction ou une
  personne). **La durée est décidée par la Direction ou le secrétariat** : encadré « Durée à décider » en tête de
  l'onglet, avec une proposition selon les faits précédents ; notification « à faire » chez eux.
- **Journal « Ce qui s'est passé »** sur les accueils Direction, secrétariat et CPE : qui a fait quoi aujourd'hui
  ou sur 7 jours (appels, absences, justificatifs, parents prévenus, punitions, colles, oublis, objets, soins,
  sorties, professeurs), par personne et par type. Jamais la caisse.
- **Agenda du personnel** : sur « Toutes les classes », vue d'ensemble — événements, devoirs et cours qui
  changent ; les cours ordinaires sont comptés par jour. Choisir une classe pour le détail. Les familles et les
  professeurs ne voient que leurs classes.
- **Portail des familles** : l'onglet « Vie scol. » devient « École » — la vie de l'école (photos, événements)
  d'abord, puis le suivi de l'enfant. Bibliothèque côté parents : seulement les livres de l'enfant (à rendre,
  déjà rendus), sans le catalogue.
- **1re STMG** : plus de choix de spécialité (l'école propose la mercatique) ; l'épreuve de 1re de sciences de
  gestion et numérique s'appuie sur l'étude de gestion.
- Base : `justified_at` et vue `v_attendance_status`, `school_forget.colle_requested`, `carnet_colles_due`,
  `is_new_student`, objets confisqués (`object_kind`, `handed_to`, durée décidée par Direction/secrétariat),
  table `activity_log` ; scénario T60.

## 20 octobre 2026 (nuit) — relevé complet de Terminale, parcours antérieur, matériel remis à plat

- **Bac blanc de Terminale : relevé complet**, comme le relevé officiel. Les notes officielles de 1re (déjà
  acquises) puis les notes du bac blanc, avec une colonne **Points** (note × coefficient), les sous-totaux et le
  total sur 100 coefficients. Même relevé dans l'application des élèves et des parents.
- **Notes de 1re (relevés officiels)** : nouvel onglet des Examens blancs. Saisie directe dans un tableau
  (classe × épreuves) ou import du modèle Excel prérempli. État par élève : complet, notes manquantes, relevé à
  demander. La projection au bac devient facultative sur le relevé imprimé.
- **Inscription : parcours antérieur.** Système de l'école d'origine (français, expression française, malgache,
  anglophone, autre). Les écoles déjà saisies sont proposées avec leur système (« Déjà connue : 3 élèves »).
  En 2de : brevet obtenu, non obtenu ou non présenté. En 1re et en Terminale : case « Redouble ». Même chose
  dans le formulaire public de pré-inscription.
- **Pièces selon la classe** : relevé du brevet (nouvel élève en 2de qui l'a obtenu), relevé des épreuves
  anticipées (nouvel élève en Terminale), relevés de l'examen (tout redoublant de 1re ou de Terminale).
- **Rubriques affichées** : déplacées des Paramètres vers Droits d'accès, onglet « Rubriques de l'école ».
- **Bibliothèque** : un prix par livre ; non rendu au bout de 30 jours → **facturé**, liste « à facturer », report
  du n° de reçu de caisse ; tant que ce n'est pas réglé, le bulletin n'est pas remis. Les parents le voient.
- **Manuels** : « Qui a quoi » — on clique sur la case d'un élève le jour où il prend le manuel ; « Tout remettre
  à la classe » ne sert qu'en début d'année. Le stock vient des entrées enregistrées dans le module (pas de
  l'inventaire). La Direction peut corriger les nombres, renommer ou supprimer un titre.
- **Inventaire** : boutons clairs par article — Utilisé (trousse), Cassé, Réparé / jeté, Racheté, Modifier,
  Supprimer (Direction). Trousse : « Ce qui a été utilisé » (quoi, combien, par qui, pour qui).
- **Soins** : en plus du Doliprane, les produits de la trousse utilisés (pansements, compresses…) sont déduits du
  stock et notés au registre. La Direction peut aussi enregistrer un passage.
- Base : parcours antérieur (`previous_system`, `dnb_status`, `repeating`), vue `v_school_directory`, prix des
  livres et facturation (`v_library_to_bill`) ; scénario T61.

## 21 octobre 2026 — colles, retards, engagements groupés, suivis individuels

- **Journal « Ce qui s'est passé »** regroupé par service : Direction, CPE, Secrétariat, puis **tous les
  enseignants ensemble** (appel, retards, oublis, punitions), avec le résumé par type.
- **Colles** : uniquement le **mercredi 13h–17h** ou le **samedi 8h–12h**. Deux colles d'un même élève ne se
  chevauchent jamais : elles se suivent (deux demandes = deux heures d'affilée). Le prochain créneau libre est
  proposé. Une **retenue** donnée par un professeur devient une vraie colle du passeport.
- **Alertes** (Direction, CPE, secrétariat) : « mercredi 14 octobre, 13h–15h : 3 élèves en colle — une personne
  doit être présente » ; « objet confisqué à rendre aujourd'hui » ; suivis individuels en alerte.
- **Retard de plus de 10 minutes** = absent pour l'heure commencée ; l'élève entre à l'heure pleine suivante
  (cours de 7h à 9h, arrivé à 7h12 : absent de 7h à 8h, entre à 8h). Cours d'une heure : il rejoint le cours suivant.
- **Engagements et attestations** : onglet « Par engagement » — on choisit l'engagement et on coche d'un coup
  les élèves (tout cocher / tout décocher). Onglet « Liste » : la Direction **crée ses engagements et
  attestations**, ou cesse d'en proposer. Modifiables toute l'année ; chaque trimestre validé part tel quel.
- **Suivis individuels** (Direction et CPE, confidentiel) : dossier lourd, demande des parents, contrat avec
  conditions (financement d'un club…). Conditions chiffrées (absences non justifiées, retards, moyenne,
  punitions), état calculé (tout va bien / alerte), notes du suivi, point envoyé aux parents, contact extérieur
  **seulement avec l'accord écrit des parents** (e-mail prérempli).
- Base : `colle_slot_ok`, chevauchement refusé, `late_entry`, `engagement_type` (catalogue modifiable),
  `student_followup` et ses notes ; scénario T62.

## 21 octobre 2026 (suite) — bulletin, accueil sans finances, prélèvement, manuels, semaines A/B

- **Bulletin** : marges identiques des quatre côtés (1,3 cm, réglables), plus d'ombre grise à l'impression
  (ni en direct ni avec le fichier .html), mention « CE BULLETIN DOIT ÊTRE CONSERVÉ. AUCUN DUPLICATA NE SERA
  DÉLIVRÉ. » en pied de **chaque page**, logo agrandi. **Ordre des matières** réglé par la Direction (↑ ↓),
  le même pour toutes les classes.
- **Accueil de la Direction** sans finances : les alertes de frais de scolarité vont dans Caisse et
  comptabilité (onglet « Impayés & relances »), les journaux séparés dans « Trésorerie ». « Mobilité
  inter-sites » retirée (les élèves de 1re et Terminale vont à Tana pour passer les épreuves, sans transfert).
- **Engagements** : l'onglet « Par élève » est retiré (saisie par engagement seulement).
- **Prélèvement Direction** (Autres mouvements d'espèces) : saisi par la Cheffe ou l'adjointe elle-même,
  il est compté tout de suite ; saisi par l'économe, il attend la confirmation de la personne concernée
  (« Je confirme » / « Ce n'est pas moi ») et n'est pas compté avant.
- **Réductions** : la précision est facultative ; un type non accordé peut être supprimé.
- **Manuels** : original ou photocopie ; une photocopie a une reliure (dos carré, reliure) et une impression
  (noir et blanc, couleur). Matière à choisir, programme 2019 à 2026 (plus ancien : « obsolète »),
  désignation facultative (« Mathématiques 4e » par défaut), le reste obligatoire.
- **Enseignants** : plus de tâches confiées par la Direction. Thème(s) et commentaire d'un devoir : facultatifs.
- **Enseignement scientifique** partagé par deux professeurs (un seul carnet, une seule moyenne, deux noms
  sur le bulletin). **Semaines A et B** dans l'emploi du temps (les semaines de vacances ne comptent pas).
- **Surveillance des colles** : pour chaque créneau, la CPE ou le secrétariat (« Qui surveille ? ») ;
  la personne désignée est prévenue, sinon les deux.
- **Réimport du modèle Excel** : fusion — les élèves déjà présents sont mis à jour, les nouveaux ajoutés,
  rien n'est effacé.
- Base : prélèvement (`withdrawn_by`, `status`), format des photocopies, `week_letter`, `detention_watch` (T63).

## 21 octobre 2026 (après-midi) — import de l'emploi du temps, écran « Emplois du temps »

- **Import de l'emploi du temps** (Importer et sauvegarder) : le fichier de l'école (onglet « EDT à importer » :
  Jour, Classe, Créneau Horaire, Matière, Enseignant, Salle, Semaine) ou l'onglet 4 du modèle complet.
  Abréviations comprises : 1e G, 1e STMG, Tle G, Tle STMG, 2nde ; HGE, P-C, Spé Maths/P-C/SVT, Eco-Droit,
  MSGN ; « E.S. P-C » et « E.S. SVT » = un seul enseignement scientifique partagé entre deux professeurs.
  « Semaine A » / « Semaine B » ; salle « - » = pas de salle.
- **Compte rendu avant l'import** : nombre de cours, lignes à corriger (jour, classe, horaire illisible…),
  chevauchements à vérifier (un professeur ou une classe à deux endroits à la fois, semaines A/B comprises),
  heures par classe et par semaine. Le nouvel emploi du temps remplace l'ancien en entier.
- **Écran « Emplois du temps »** (Pédagogie) : par classe ou par professeur, semaine A ou B (la semaine en
  cours est indiquée ; la semaine de la rentrée, lundi 7 septembre, est une semaine A), imprimable.
  L'agenda et les changements d'emploi du temps utilisent l'emploi du temps importé.
- Essai avec le fichier réel de l'école (185 cours, gardé hors du dépôt) : aucune ligne rejetée ;
  deux chevauchements signalés en Terminale générale (spécialités physique-chimie et SVT le lundi).
- Modèle Excel complet : onglet 4 au même format que le fichier de l'école (avec la colonne Semaine).
