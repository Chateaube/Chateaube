# Mise en ligne de l'ENT sur Supabase

Fichier à installer : `installation.sql` (généré par `build.sh` à partir de `../db/schema.sql`, `functions.sql`,
`seed.sql` et `10_supabase.sql`). Il ne contient **aucune donnée personnelle** : seulement la structure, les
règles d'accès et les données de référence (niveaux, matières, motifs…).

## 1. Créer le projet (Direction, 15 minutes)
1. supabase.com → créer un compte avec l'adresse de l'école → **New project**.
2. Nom `ent-chateaubriand`, région **Europe (Paris ou Frankfurt)**, mot de passe de base : à garder pour soi.
3. **Project Settings › API** : noter la *Project URL* et la clé *anon public* (à transmettre).
   Ne jamais transmettre la clé *service_role* ni le mot de passe de la base.

## 2. Installer la base (une seule fois, sur un projet neuf)
1. Ouvrir `installation.sql`, tout copier.
2. Supabase › **SQL Editor** › *New query* → coller → **Run**. Attendre « Success ».

## 3. Créer le premier compte Direction
1. Supabase › **Authentication › Users** › *Add user* › *Create new user* : e-mail et code de la Direction,
   cocher *Auto Confirm User*.
2. SQL Editor :
   ```sql
   select ent_first_direction('adresse@ecole.mg', 'direction', 'Prénom', 'NOM');
   ```
   (`direction` est l'identifiant de connexion.) Les autres comptes se créent ensuite depuis l'ENT.

## Règles d'accès (résumé)
- Professeur : ses services (devoirs, notes, bonus/malus, validation, appréciations) et l'appel de ses classes.
- Vie scolaire : toutes les absences, retards et punitions ; aucune note.
- Secrétariat : élèves, inscriptions, absences ; notes et bulletins en lecture.
- Direction : tout, y compris les comptes et les rôles.
- Personne non connectée : rien (sauf retrouver l'adresse de connexion à partir d'un identifiant).

Tests locaux : `fake_supabase.sql` puis `installation.sql` puis `test_supabase.sql` (voir l'en-tête de chaque fichier).

## 4. Mise à jour 1 — comptes du personnel (une seule fois)
1. SQL Editor › New query → coller le contenu de `20_comptes.sql` → Run.
2. **Edge Functions** › *Deploy a new function* › *Via Editor* : nom `comptes`, coller `functions/comptes/index.ts`
   (l'adresse technique de la fonction est réglée dans `VITE_FN_COMPTES` de `ent/prototype/.env.app` ; installée ici sous
   `dynamic-processor` : renommer la fonction dans Supabase ne change pas cette adresse),
   **Deploy**. (La fonction utilise la clé secrète du projet, qui reste sur le serveur de Supabase.)
3. **Authentication › Sign In / Providers** : désactiver « Allow new users to sign up » (seule la Direction crée les comptes).
4. **Authentication › URL Configuration** : *Site URL* = adresse de l'application
   (`https://chateaubriand.pro/ent/`), pour les liens « code oublié ».

## Application
La version installable (`npm run build:app`, mode `app`, réglages dans `ent/prototype/.env.app`) demande la
connexion (identifiant + code) et n'affiche jamais d'exemples fictifs. La démonstration (claude.ai) reste
hors ligne, avec ses exemples. La Direction crée les comptes dans Réglages › Comptes du personnel.

## 6. Mise à jour 3 — carnets de notes en ligne (une seule fois)
1. SQL Editor › New query → coller le contenu de `30_carnets.sql` → Run. En bas : `ent_doc` et `ent_doc_history`.
2. Dans l'ENT (Direction) : **Pédagogie › Notes reçues › Envoyer les classes aux professeurs** (depuis l'ordinateur où
   le modèle Excel a été importé). À refaire après un nouvel import ou une fiche d'agent modifiée.
3. Les professeurs ouvrent **Notes et appréciations** : chaque saisie part sur le serveur (« ✓ Enregistré sur le
   serveur à … ») ; sans réseau, elle reste sur l'appareil et repart toute seule.
4. **Notes reçues** montre ce que chacun a saisi et exporte tout en Excel. L'historique (`ent_doc_history`) garde les
   versions précédentes de chaque carnet (une toutes les 10 minutes au plus), lisible par la Direction seule.

## 7. Mise à jour 4 — portail des élèves (une seule fois)
1. SQL Editor › New query → coller `40_eleves.sql` → Run (en bas : 10 règles).
2. Edge Functions › fonction des comptes › Code : remplacer par `functions/comptes/index.ts` (rôle ELEVE ajouté) → Deploy.
3. Dans l'ENT (Direction) : Élèves › Portail des élèves (comptes) → « Envoyer aux élèves » (emploi du temps, calendrier),
   puis choisir une classe → « Créer les comptes » → imprimer les fiches.
Les élèves voient : emploi du temps du jour, agenda, règlement et chartes, fiche d'orientation (2de, Terminale) et
calendrier Parcoursup. Les notes s'ouvrent le 17 décembre ; les autres rubriques sont « en cours de création ».

## 8. Mise à jour 5 — conseils de classe en ligne (une seule fois)
1. SQL Editor › New query → coller `50_conseils.sql` → Run (en bas : 11 règles).
2. Dans l'ENT : **Pédagogie › Conseils de classe** (Direction) ou **Notes et conseils › Conseils de classe**
   (secrétariat). La grille se remplit avec les notes des carnets des professeurs (« Actualiser les notes »).
3. Décision et appréciation générale : le secrétariat les tape et les envoie, la Direction valide. Tout est sur le
   serveur (une fiche par élève) : chacune travaille depuis son poste. Les appréciations validées vont sur le bulletin ;
   la moyenne générale reste sur la grille, jamais sur le bulletin.

## 9. Mise à jour 6 — données partagées entre les bureaux (une seule fois)
1. SQL Editor › New query → coller `60_partage.sql` → Run (en bas : 13 règles).
2. Se connecter d'abord sur **l'ordinateur de la Direction qui contient l'import** : au premier démarrage, tout ce
   qu'il contient (élèves, caisse, paiements repris, vie scolaire, réglages…) part sur le serveur. Ensuite le
   secrétariat et la CPE se connectent : ils reçoivent les données, et chaque saisie est partagée en quelques secondes.
3. Accès : caisse, salaires, inscriptions, paiements → Direction et secrétariat ; élèves, vie scolaire, agenda,
   annonces, réglages → Direction, secrétariat et CPE. Rien pour les professeurs, les élèves et les parents.

## 10. Mise à jour 7 — classes en commun (une seule fois)
1. SQL Editor › New query → coller `70_classes_communes.sql` → Run (en bas : 16 règles).
2. Classe commune (même matière, deux professeurs) : chacun saisit ses devoirs et voit l'avancement commun
   (« 3 / 4 notes : vous 2, Hery 1 ») ; une seule moyenne sur tous les devoirs. Enseignement scientifique : 50/50.
   Une seule appréciation au bulletin : le premier qui l'écrit (ou le professeur choisi dans Notes reçues).

## 11. Mise à jour 8 — rubriques ouvertes aux professeurs (une seule fois)
1. SQL Editor › New query → coller `80_partage_professeurs.sql` → Run (en bas : 19 règles).
2. Les professeurs ont alors : Vie de classe et Fil de l'élève (leurs colles et observations ; jamais les soins),
   Examens blancs (saisie des notes de leurs matières), Grilles de notes, Vie de l'école (lecture).

## 12. Mise à jour 9 — ouverture de Tana (une seule fois)
1. SQL Editor › New query → coller `90_sites.sql` → Run (en bas : 21 règles, ou 25 si les mises à jour 12 et 13 sont déjà installées).
2. Fonction des comptes : remplacer son code par `functions/comptes/index.ts` (Edge Functions › la fonction
   des comptes › Code → coller → Deploy). Elle range chaque nouveau compte sur son site.
3. Effet : les comptes Direction voient les deux sites, avec le sélecteur Tamatave / Tana en haut (la Cheffe
   d'établissement, pour les deux sites ; la Directrice adjointe à Tamatave, qui intervient à distance pour Tana) ;
   tous les autres comptes existants restent sur Tamatave et ne voient jamais Tana.
4. Sur Tana (sélecteur), Gestion des agents › « Nouvel agent à Tana » : Économe (caisse, dépenses, salaires,
   trésorerie, inscriptions) ou BVS (vie scolaire). Ces comptes ne voient que Tana.

## 13. Mise à jour 10 — sécurité de la connexion et numéros de reçus (une seule fois)
1. Fonction des comptes : remplacer son code par `functions/comptes/index.ts` → Deploy (« code oublié » passe par elle).
2. SQL Editor › New query → coller `100_connexion.sql` → Run (en bas : « ok »).
3. Effet : la page de connexion ne révèle plus l'e-mail d'un compte ; 5 codes faux en 15 minutes bloquent
   l'identifiant 15 minutes ; les numéros de reçus sont donnés par le serveur (jamais deux fois le même).

## 14. Mise à jour 11 — connexion : 3 essais (une seule fois)
1. SQL Editor › New query → coller `110_connexion_3_essais.sql` → Run (en bas : « ok »).
2. Effet : 3 codes faux en 15 minutes bloquent l'identifiant 15 minutes ; un compte sans code classique ne
   provoque plus « Connexion impossible ».

## 15. Mise à jour 12 — vie scolaire dans le portail des élèves (une seule fois)
1. SQL Editor › New query → coller `120_vie_scolaire_eleves.sql` → Run (en bas : 22 règles).
2. Effet : chaque élève voit sa vie scolaire (absences, retards, oublis, punitions, colles, objets) ; elle est
   mise à jour par les postes de la Direction, du secrétariat et de la vie scolaire, dans la minute.

## 16. Mise à jour 13 — droits des professeurs resserrés (une seule fois, après la 12)

Dans **SQL Editor**, collez tout le fichier `130_droits_professeurs.sql`, puis **Run**. Les deux dernières lignes doivent afficher **ok**.

Ce que cela change :
- la liste des comptes (noms, identifiants, adresses e-mail) n'est plus lisible que par la Direction ; chacun voit seulement son propre compte ;
- les professeurs lisent toujours la vie de classe (fiche de l'élève), mais n'écrivent plus que **leurs propres lignes** : leurs punitions, leurs oublis et colles, leurs objets confisqués, leur journal ; et les notes des examens blancs (pas les sessions ni leur publication). Ils ne peuvent plus rien supprimer ni modifier ce qu'un collègue ou la vie scolaire a saisi ;
- la Direction, le secrétariat et la vie scolaire gardent tous leurs droits. Aucune donnée n'est modifiée ni effacée.

Les lignes saisies par un professeur **avant** cette mise à jour ne portent pas sa signature : il ne pourra plus les corriger lui-même (la vie scolaire ou la Direction le peuvent).

## 17. Mise à jour 14 — blocage progressif de la connexion (une seule fois, après la 13)

Dans **SQL Editor**, collez tout le fichier `140_connexion_progressive.sql`, puis **Run**. La dernière ligne doit afficher **ok**.

Codes faux sur un même identifiant (dans l'heure) : 3 → bloqué 1 minute ; 4 → 5 minutes ; 5 → **bloqué jusqu'à ce que la Direction donne un nouveau code** (Comptes › « Nouveau code » ; l'identifiant y est marqué « bloqué »). Les comptes de la Direction ne sont jamais bloqués plus de 15 minutes (sinon personne ne pourrait les débloquer). Aucune donnée de l'école n'est modifiée.

## 18. Mise à jour 15 — suivi des mises à jour (une seule fois, après la 14)

Dans **SQL Editor**, collez tout le fichier `150_suivi_mises_a_jour.sql`, puis **Run**. La dernière ligne affiche la liste des mises à jour installées ; elle doit finir par **150**. Un numéro absent = ce fichier est à lancer.

Ensuite, l'accueil de la Direction indique lui-même, dans l'ordre, les fichiers qui manqueraient. Lecture seule : aucune donnée n'est modifiée.

## 19. Mise à jour 16 — contrôle des données par le serveur (une seule fois, après la 15)

Dans **SQL Editor**, collez tout le fichier `160_controle_donnees.sql`, puis **Run**. La dernière ligne doit finir par **160**.

Le serveur refuse désormais, pour les rubriques partagées : une liste remplacée par autre chose, une liste d'au moins 20 lignes qui en perdrait plus de la moitié d'un coup, et un dossier de plus de 8 Mo. L'application reprend alors la version du serveur et l'indique (« Modification refusée par le serveur… »). Aucune donnée existante n'est modifiée.

## 20. Mise à jour 17 — notes envoyées aux élèves par les professeurs (une seule fois, après la 16)
1. SQL Editor › New query → coller `170_notes_eleves.sql` → Run. En bas : la liste doit finir par 170.
2. À partir du 2e trimestre, chaque devoir validé par un professeur part sur le compte des élèves concernés,
   même si les autres matières ne sont pas encore validées. Le professeur n'écrit que sa matière, dans ses classes.


## 21. Mise à jour 21 — vues protégées (une seule fois, après la 20)
1. SQL Editor › New query → coller `210_vues_protegees.sql` → Run. En bas : `vues_non_protegees` = **0**,
   `fonctions_sans_chemin_fixe` = **0**, et la liste doit finir par 210.
2. Corrige l'alerte « Security Definer View » du Security Advisor (v_published_grades et les autres vues) : chaque vue
   lit désormais avec les droits de la personne connectée. Avant, n'importe quel compte connecté pouvait les lire
   par l'API. L'application ne se sert d'aucune de ces vues : rien ne change pour les utilisateurs.
3. Corrige aussi « Function Search Path Mutable » : chaque fonction reçoit un chemin de recherche fixe.
4. « Extension in Public » (citext, btree_gist) reste affiché, volontairement : ces deux extensions définissent le type
   des adresses e-mail et des contraintes de réservation ; les déplacer toucherait des tables en service, pour un
   risque très faible (seule la Direction peut créer des objets dans la base). Alerte à ignorer.

## Certificats envoyés par e-mail (Brevo, gratuit : 300 e-mails par jour)
L'ENT fabrique le PDF signé et tamponné ; la fonction `comptes` l'envoie avec Brevo. À régler une fois, par la Direction :
1. brevo.com → créer un compte gratuit avec l'adresse de l'école.
2. Brevo › **Expéditeurs, domaines et IP dédiées** › **Domaines** › *Ajouter un domaine* : `chateaubriand.pro`.
   Brevo affiche 3 ou 4 lignes DNS (code Brevo, DKIM, DMARC) : les ajouter dans les réglages DNS du domaine,
   **sans toucher** aux lignes existantes du site (A / CNAME de GitHub Pages). Puis *Authentifier* dans Brevo.
3. Brevo › **Expéditeurs** › ajouter `certificats@chateaubriand.pro` (nom : Lycée Chateaubriand).
4. Brevo › **SMTP et API** › **Clés API** › *Générer* : copier la clé (elle ne se montre qu'une fois).
5. Supabase › **Edge Functions** › **Secrets** : `BREVO_API_KEY` = la clé ; `MAIL_FROM` = `certificats@chateaubriand.pro` ;
   `MAIL_REPLY_TO` = l'adresse de l'école qui reçoit les réponses. Ne jamais transmettre la clé à personne.
6. Supabase › **Edge Functions** › `comptes` : coller le nouveau code de `functions/comptes/index.ts` › *Deploy*.
Ensuite : Documents à signer › certificat signé « par e-mail » › **Envoyer par e-mail**.

## Copie de chaque e-mail pour la Direction
Chaque e-mail envoyé (certificats, relances, absences) part aussi en copie cachée à l'adresse `MAIL_REPLY_TO`.
Chaque e-mail finit par « message automatique, merci de ne pas y répondre » et les coordonnées du site (Tamatave ou Tana).
Pour une autre adresse de copie : ajouter le secret `MAIL_COPY`. Activation : recoller `functions/comptes/index.ts` › Deploy.
Une copie compte comme un e-mail de plus dans les 300 par jour de Brevo.

## E-mails aux parents : relances et absences / retards (même réglage Brevo)
Installer `230_journal_mails.sql` (SQL Editor › Run) : il note chaque envoi pour ne jamais envoyer deux fois.
- **Absences et retards** : envoyés tout seuls (3 derniers jours, une fois par absence) aux parents dont l'e-mail est dans la fiche élève.
- **Relances** : Finances › Relances › bouton **Envoyer par e-mail** (une famille) ou pour toutes les familles. Une seule relance par famille et par jour.
L'ENT n'envoie ni SMS ni WhatsApp.

## Professeurs de Tana dans l'ENT (mise à jour 240)
1. SQL Editor : coller `240_profs_tana.sql` › Run (la liste doit finir par 240).
2. ENT, site Tana › Comptes › « ＋ Nouvel agent à Tana », fonction **Professeur** : imprimer la fiche d'accès.
3. Même écran › carte « Professeurs de Tana : relier le compte aux notes » : choisir le compte de chaque professeur › **Relier**.
   Ses notes du 1er trimestre (reprises des fiches) passent sur son compte ; rien n'est effacé.
Le professeur de Tana ne voit que ses classes de Tana et son carnet. Il ne voit rien de Tamatave.

## Appel en ligne des professeurs (mise à jour 250)
1. SQL Editor : coller `250_appel_professeurs.sql` › Run (la liste doit finir par 250).
2. ENT › Droits d'accès › Rubriques de l'école › **Appel en ligne (professeurs)** › Visible.
Le professeur fait l'appel de ses cours (emploi du temps des classes envoyé par la Direction). Les absences et retards
arrivent à la vie scolaire ; les parents sont prévenus au prochain envoi (8 h, 14 h, 17 h). Le professeur ne justifie
rien et ne touche pas aux lignes des autres. La vie scolaire garde tous ses droits.
Tana aussi : le professeur de Tana fait l'appel de ses cours de Tana, avec les mêmes règles.

## Cahier de textes en ligne (mise à jour 260)
1. SQL Editor : coller `260_cahier_de_textes.sql` › Run (la liste doit finir par 260).
2. Le jour où l'école passe au cahier en ligne : ENT › Droits d'accès › Rubriques de l'école › **Cahier de textes en ligne** › Visible.
Chaque professeur écrit ses séances (fait en classe, travail à faire) ; il ne touche pas à celles des collègues.
L'élève voit le cahier de sa classe seulement (accueil : « Travail à faire »). Pas de pièces jointes en ligne (place sur le serveur).

## Comptes des parents (mise à jour 270)
1. SQL Editor : coller `270_comptes_parents.sql` › Run (la liste doit finir par 270).
2. Edge Functions › `comptes` : recopier le nouveau `functions/comptes/index.ts` › Deploy (il accepte maintenant les comptes parents).
3. ENT › Portail des élèves › carte **3. Comptes des parents** : pour chaque élève (qui a déjà son compte), bouton **＋ Prénom Nom**
   du responsable (onglet 2 du modèle) › imprimer la fiche d'accès. Frère ou sœur : le même compte est relié aux deux.
Le parent voit, pour chacun de ses enfants : cours du jour, travail à faire, notes publiées, vie scolaire, agenda,
règlement. Il n'écrit rien (pas d'orientation à remplir, pas de demande de certificat).

## ENT en refonte, le temps d'une modification (mise à jour 280)
1. SQL Editor : coller `280_fermeture_ent.sql` › Run (la liste doit finir par 280). Cela ne change rien pour les utilisateurs.
2. ENT › Gestion › Paramètres › carte **Refonte de l'ENT** : date annoncée (facultatif) › **Mettre en refonte**. Ensuite, **Rouvrir à tous**.
Pendant ce temps, seuls les comptes de la Direction entrent ; les autres voient la page animée. Aucune donnée n'est effacée.
La date est une annonce : l'ENT ne se rouvre pas tout seul. Secours dans SQL Editor : `UPDATE ent_fermeture SET closed = false;`
Entrer pendant ce temps (Direction) : par la connexion du site public, ou en appuyant sur la mention « © » en bas de la page.

## Droits resserrés (mise à jour 290)
À faire dans cet ordre, sans rien effacer :
1. SQL Editor : coller `290_droits_resserres.sql` › Run (la liste doit finir par 290).
2. Edge Functions › `comptes` : recopier `functions/comptes/index.ts` › Deploy (sans l'étape 1, les e-mails sont refusés).
Effet : le « hors comptes » de Tamatave est réservé à la Direction ; la vie scolaire ne lit plus les frais des familles ;
un professeur ne change que les notes d'examen blanc de ses matières et le cahier de textes de ses classes ; le BVS de Tana
ne lit plus les carnets ; un e-mail ne part qu'à une adresse déjà enregistrée dans l'ENT du site.
La liste des classes doit avoir été envoyée aux professeurs : c'est elle qui dit leurs matières et leurs classes.
