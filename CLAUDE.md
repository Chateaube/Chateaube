# Site et ENT du Lycée Chateaubriand : règles du projet

- `index.html`, `actualites.js`, `images/` : site public, https://chateaubriand.pro
- `ent/prototype/` : code de l'ENT (React, Vite, Tailwind). `ent/index.html` est **construit** : ne jamais le modifier à la main.
- `ent-essai/` : site d'essai, construit lui aussi.
- `ent/supabase/` : base de données, une mise à jour SQL par fichier numéroté (voir `LISEZMOI.md`).

Publié par GitHub Pages dès que `main` change. Deux sites : Tamatave (TMV) et Tana (TANA).

## Règles à toujours respecter
- Répondre en français, avec des mots simples, une étape à la fois. Écrire « Lycée Chateaubriand », rien d'autre.
- **Le dépôt est public.** Jamais de nom réel (élève, parent, personnel), de note, de paiement, de salaire ni de taux horaire dans le code, les tests, les commentaires ou les messages de commit. Exemples inventés seulement. Un fichier réel (Excel, CSV, photo) se lit en local et ne se publie jamais.
- Jamais de mot de passe ni de clé secrète, ni demandés, ni écrits. La Direction les saisit elle-même dans Supabase.
- **Ne jamais effacer ni écraser les données de l'école.** Un SQL doit pouvoir être relancé sans danger ; c'est la directrice adjointe qui le lance.
- Ne jamais toucher aux comptes de la Direction.
- Style du site public (`index.html`) et de l'ENT (`src/styles/cahier.css`) repris de DÉCLIC : panneaux en verre, bleu du logo, images en relief, aucun emoji, une seule largeur de page. Dans l'ENT, les raccourcis sont des tuiles en verre glacé (image, nom, description), pas des livres ni des cahiers.
- Ne pas changer la police : Lexend à l'écran, Quicksand et Poppins sur les documents imprimés, Calibri sur le bulletin.
- Les élèves sont candidats libres : pas de contrôle continu. L'école est laïque.
- L'ENT n'envoie ni SMS ni WhatsApp. Solutions gratuites ; rester dans les quotas de Supabase et de Brevo.
- Les remarques sur les élèves dans le relevé d'absences ne sont jamais montrées.
- Comptabilité : usage simple, mais règles comptables respectées ; ne jamais supprimer une écriture sans action de l'utilisateur.
- Plusieurs conversations travaillent ici : `git fetch` puis fusionner `origin/main` avant de publier. Jamais de publication forcée.

## Avant de publier (dans `ent/prototype`)
1. `npm test`
2. `npm run build:app`
3. `node tests/ecrans.cjs` (demande Playwright). En parallèle : `QUI=p0 PART=1/4` à `4/4`, `QUI=b1 PART=1/2` et `2/2`, `QUI=c1`, `QUI=p1`, `QUI=p2`, `QUI=ouverture`. Chaque partie doit dire « Aucun problème ».
4. `node scripts/build-essai.mjs`
5. Droits d'accès modifiés : lancer `ent/supabase/test_*.sql` sur une base locale.
6. Après publication : vérifier l'adresse en ligne et l'onglet Actions de GitHub. Dire de fermer tous les onglets de l'ENT puis de le rouvrir.

Sujet sensible (comptes, droits, argent) : faire relire le changement avant de publier.
