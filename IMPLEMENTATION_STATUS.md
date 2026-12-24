# Ma semaine : état d'avancement

Dernière mise à jour : 19 novembre 2026 (missions 1 et 2).

## Mission 1 : connexion Google facultative et profil étudiant (terminée)

### Ce qui a été fait

- Bouton « Mon compte » (icône personne) dans l'en-tête, à côté du bouton de thème. Les trois rubriques (Horaire, Étude, Rentrée) et la navigation n'ont pas été modifiées.
- Fenêtre « Mon compte », dans le style de la fenêtre d'import d'horaire (mêmes couleurs, cartes arrondies, boutons, polices).
  - Sans compte : texte rassurant et bouton « Continuer avec Google ».
  - Connecté : photo Google (ou initiale), nom, Gmail, carte « Profil étudiant » (Université, Promotion ou niveau d'études, modifiables), boutons Enregistrer et Se déconnecter.
- Authentification : Firebase Authentication, fournisseur Google, fenêtre pop-up (`signInWithPopup`), choix du compte à chaque fois. Session conservée par Firebase (stockage local du navigateur). Déconnexion à tout moment.
- Erreurs gérées : fenêtre fermée ou annulée (silencieux), pop-up bloqué, réseau absent, domaine non autorisé, Google non activé, trop de tentatives, compte désactivé, stockage bloqué, module impossible à charger (bouton « Réessayer »). Aucune erreur ne bloque l'application.
- Tant que `firebase-config.js` est vide : le module Firebase n'est même pas chargé, le bouton Google est désactivé avec un message clair. Aucune connexion n'est simulée.
- Profil étudiant conservé localement dans la clé `ma-semaine-profile` (`{university, level, updatedAt}`). Il reste après une déconnexion. Aucune autre clé de stockage n'est lue ni modifiée.

### Architecture retenue

Application statique, sans étape de build, déployée telle quelle par GitHub Pages (branche `main`, racine). Cette contrainte a été conservée.

- `account.js` : toute la logique compte + profil + interface (script classique, `defer`). Indépendant du script principal minifié de `index.html`.
- Firebase Auth est compilé une fois en un seul module local (`vendor/firebase/firebase-auth.js`, 114 Ko, Firebase 13.4.0), comme déjà fait pour Tesseract : aucun code chargé depuis un site tiers, et le module est précaché pour le mode hors connexion.
- Le module n'est chargé que si Firebase est configuré, pendant un temps d'inactivité après le démarrage (ou à l'ouverture de « Mon compte »).
- Les chaînes affichées venant de Google (nom, e-mail) sont écrites avec `textContent`, jamais en HTML.

### Fichiers

Nouveaux :

- `account.js`
- `firebase-config.js` : configuration Web Firebase, **vide pour l'instant** (valeurs publiques par conception)
- `.env.example` : paramètres à renseigner
- `scripts/gen-firebase-config.mjs` : génère `firebase-config.js` depuis `.env`
- `scripts/vendor-firebase.sh` : régénère le module Firebase local
- `vendor/firebase/firebase-auth.js`, `entry.js`, `VERSIONS.json`
- `.gitignore` (ignore `.env` et `node_modules/`)
- `IMPLEMENTATION_STATUS.md`

Modifiés :

- `index.html` : deux balises `<script>` ajoutées avant `</body>` et quelques règles CSS ajoutées à la fin de la feuille de style (préfixes `.acct-*`, `.gbtn`, `.imp-ok`). Rien d'autre.
- `sw.js` : `CACHE` passé de `ma-semaine-v11` à `ma-semaine-v12` (devenu `v13` en mission 2), trois fichiers ajoutés au précache.

### Ce que Guy doit configurer dans Firebase (non fait, aucun accès au projet)

1. Console Firebase (https://console.firebase.google.com) : créer un projet (ou en choisir un), sans Google Analytics si inutile.
2. Ajouter une application **Web** (icône `</>`) et copier la « Configuration SDK ».
3. Authentication > Méthode de connexion > activer **Google**, choisir l'e-mail d'assistance du projet.
4. Authentication > Paramètres > **Domaines autorisés** : ajouter `guynoulutangu17-ai.github.io` (le domaine seul, sans `/ma-semaine/`). `localhost` y est déjà pour les tests.
5. Remplir la configuration, au choix :
   - copier `.env.example` en `.env`, le remplir, puis `node scripts/gen-firebase-config.mjs` ; ou
   - éditer directement `firebase-config.js` (champs `apiKey`, `authDomain`, `projectId`, `appId`, et si présents `storageBucket`, `messagingSenderId`).
6. Changer le numéro de `CACHE` dans `sw.js` (v13, etc.), commit et push sur `main`.
7. Ne jamais ajouter de clé privée ni de compte de service dans le dépôt. La clé `apiKey` Web n'est pas un secret ; la sécurité repose sur les domaines autorisés et, en mission 2, sur les règles Firestore.

### Tests réalisés (Chrome 153.0.8010.12 sans interface, écran 390×780, site servi sous `/ma-semaine/` comme sur GitHub Pages)

28 vérifications automatisées, toutes réussies :

| Test | Résultat |
|---|---|
| Ouverture sans compte, onglets Horaire / Étude / Rentrée | OK |
| Ouverture de « Mon compte » ne crée ni ne modifie aucune clé de stockage | OK |
| Note existante conservée après rechargement | OK |
| Firebase non configuré : bouton Google désactivé, message clair, aucune erreur JS | OK |
| Firebase « configuré » (valeurs factices) avec le **vrai** module local : chargement correct, bouton actif, aucune erreur JS | OK |
| Erreurs (fenêtre fermée, pop-up bloqué, réseau, domaine non autorisé) : bon message, application jamais bloquée | OK, avec module Firebase simulé |
| Connexion, affichage nom et e-mail, modification et enregistrement du profil, conservation après rechargement, déconnexion, profil gardé après déconnexion | OK, avec module Firebase simulé |
| Hors connexion : cache v12 contient `account.js`, la config et le module Firebase ; l'application et la fenêtre compte s'ouvrent sans réseau | OK |
| Chemins relatifs sous `/ma-semaine/` (aucun chemin absolu ajouté) | OK |

Deux défauts trouvés et corrigés pendant les tests : la touche Échap ne fermait pas la fenêtre quand le bouton Google était désactivé, et l'initiale de l'avatar était mal alignée.

### Non testé (à vérifier par Guy une fois Firebase configuré)

- **Une vraie connexion Google** : impossible ici (pas de projet Firebase, accès réseau limité). Les scénarios de connexion ont été testés avec un module simulé, qui valide l'interface et la logique de l'application, pas Google ni Firebase.
- La conservation d'une vraie session Firebase entre deux ouvertures (assurée par Firebase, non vérifiée de bout en bout).
- Le comportement de la fenêtre pop-up sur un vrai téléphone Android, y compris l'application installée en PWA.
- L'installation PWA, les rappels, l'import par photo, le Pomodoro : le code de ces fonctions n'a pas été modifié, mais seuls les onglets, la note et le chargement ont été exercés ici.

### Problèmes ou points d'attention

- Choix de la fenêtre pop-up plutôt que la redirection : `signInWithRedirect` est peu fiable sur GitHub Pages avec un `authDomain` en `firebaseapp.com` (partitionnement du stockage des navigateurs récents). Si des téléphones bloquent les pop-up, le message l'explique ; ne pas passer à la redirection sans héberger le domaine d'authentification.
- La photo de profil vient de `googleusercontent.com` : elle ne s'affiche pas hors connexion (l'initiale la remplace).
- Le script principal de `index.html` est minifié et n'a pas été touché. Pour toute intégration profonde en mission 2, préférer des événements ou des fonctions exposées par `account.js` plutôt que de modifier ce script.

## Mission 2 : sauvegarde cloud et synchronisation (code terminé, non testé avec un vrai Firebase)

**Important : la synchronisation réelle n'a pas pu être testée.** Aucun projet Firebase n'est configuré (`firebase-config.js` est vide) et l'émulateur Firestore ne peut pas être téléchargé depuis l'environnement de travail. Tant que Firebase n'est pas configuré, rien de tout cela ne s'active : l'application fonctionne comme avant, sans compte.

### Ce qui a été fait

- Sauvegarde automatique dans `users/{uid}/sync/state` (un seul document par étudiant) dès qu'un compte est connecté : classe (`ma-semaine-cls`), horaire personnalisé (`ma-semaine-custom`), profil (université, promotion) et, pour chaque classe A, B, C, tout l'état (`l1a|l1b|l1c-planner-v2`) : notes, rappels, cours annulés (`off`, `offDay`), séances terminées (`done`), progression, planning de révision (`plan`), tâches et questions (`q`), thème, rappel .ics, rythme du minuteur.
- Rien n'a été ajouté à l'état existant de l'application : `sync.js` surveille les écritures locales et lit les mêmes clés.
- Écritures groupées : une seule écriture 3 secondes après la dernière modification, en transaction, et aucune écriture s'il n'y a rien de nouveau.
- Fusion à trois voies par élément et par champ (local, dernière version synchronisée, cloud) dans `sync-core.js` : les rappels gardent leurs identifiants, pas de doublon, les suppressions sont propagées par marqueurs (purgés après 180 jours), la modification l'emporte sur une suppression concurrente, deux notes modifiées en même temps sont **toutes deux conservées**, et toute version écartée est mise de côté (`ma-semaine-conflicts`, exportable via « Copies de sécurité »).
- Première connexion : copie de sécurité des données locales (`ma-semaine-premerge`), fusion, puis relecture du cloud pour vérifier que chaque donnée y est avant de considérer la migration terminée. Répétable sans doublon.
- Hors connexion : les données restent locales, un statut « Modifications en attente » s'affiche, nouvelles tentatives espacées (5 s à 5 min) et reprise automatique au retour du réseau.
- Deux appareils : un écouteur détecte les changements, les mises à jour du cloud sont appliquées sans jamais écraser une modification locale faite entre-temps (rechargement automatique au démarrage ou quand l'application est en arrière-plan, sinon bouton « Appliquer les mises à jour »).
- Carte « Sauvegarde » dans « Mon compte » : Synchronisé, Synchronisation en cours, Modifications en attente, Erreur de synchronisation, date de dernière synchronisation réussie, « Synchroniser maintenant ». « Synchronisé » n'apparaît que si l'envoi a été confirmé.
- Déconnexion sûre (avec confirmation) : envoi final, mise à l'abri locale de ce qui n'a pas pu être envoyé (restaurée à la reconnexion avec le même compte), puis retrait des données du téléphone. Le compte et le cloud ne sont jamais supprimés. Un autre compte ne voit rien de l'ancien.
- Firestore est compilé **sans cache persistant** (mémoire seulement) : aucune donnée de compte ne reste dans IndexedDB sur un appareil partagé. La copie hors connexion est le stockage local de l'application, retiré à la déconnexion.

### Nouveaux fichiers et modifications

Nouveaux : `sync-core.js` (fusion, validation), `sync.js` (Firestore, hors connexion, comptes), `firestore.rules`, `firebase.json`, `tests/` (`sync-core.test.js`, `firestore-rules.test.mjs`, `browser/`).
Modifiés : `account.js` (carte Sauvegarde, déconnexion sûre, démarrage de la synchro), `index.html` (2 balises script, CSS `.sync-*`), `sw.js` (cache `v13`, nouveaux fichiers), `vendor/firebase/*` (module recompilé avec Firestore, 580 Ko, chargé seulement si Firebase est configuré, mis en cache à la première utilisation).

### Règles de sécurité Firestore (`firestore.rules`)

- Lecture et écriture uniquement sur `users/{uid}/sync/state` et seulement si `request.auth.uid == uid`. Tout le reste est refusé. Aucune règle publique.
- Écriture : champs limités à `v`, `leaves`, `rev`, `updatedAt` ; `leaves` doit être une table de 3000 entrées au plus ; `rev` doit augmenter d'exactement 1 ; `updatedAt` doit être l'heure du serveur.
- Suppression refusée (se déconnecter ne supprime jamais le compte ni ses données).
- Limite connue : les règles ne peuvent pas inspecter chaque entrée. Le contenu est donc validé par l'application à la lecture (`fromRemote` rejette les clés, types et tailles inattendus). Firestore limite aussi un document à 1 Mo.
- À faire dans la console : **publier ces règles** (copier `firestore.rules` dans Firestore > Règles > Publier, ou `firebase deploy --only firestore:rules`). Sans cela, la base est refusée ou, selon le mode choisi à la création, trop ouverte : choisir le **mode production** à la création.

### Opérations qui nécessitent ton intervention (en plus de celles de la mission 1)

1. Console Firebase > Firestore Database > Créer une base de données, **mode production**, région proche (ex. `europe-west`).
2. Publier `firestore.rules` (voir ci-dessus).
3. Remplir `firebase-config.js` (étapes de la mission 1, déjà décrites plus haut), vérifier le domaine `guynoulutangu17-ai.github.io` dans Authentication, puis pousser sur `main`.
4. Tester pour de vrai (voir liste ci-dessous), puis, si tout est bon, rien d'autre : la synchronisation démarre dès la première connexion.

### Tests réalisés

**Tests réels : aucun** (pas de projet Firebase, émulateur indisponible).

Tests **simulés**, avec un SDK Firebase simulé et un cloud en mémoire partagé entre plusieurs appareils virtuels (Chrome, écran 390×780) :

- 13 tests unitaires du moteur de fusion (`node tests/sync-core.test.js`) : restauration complète, première fusion sans doublon et répétable, deux notes modifiées en même temps, suppressions et marqueurs, séances liées au planning, conflits, modification contre suppression, validation des données reçues, clé locale illisible jamais écrasée.
- 33 tests navigateur de synchronisation : migration des données locales (copie de sécurité, vérification, aucune écriture si rien ne change), sauvegarde groupée (3 frappes, une seule écriture), restauration sur un « nouveau téléphone » (note, rappels et leurs identifiants, cours annulé, séances faites, thème, classe, profil), deux appareils (rappels, séances, cours annulés fusionnés, suppression propagée, notes simultanées conservées), hors connexion (statut jamais « Synchronisé », rien d'écrit, reprise au retour du réseau), séparation de deux comptes et déconnexion (données retirées du téléphone, cloud intact, modifications non envoyées mises à l'abri puis retrouvées).
- 28 tests de non-régression de la mission 1 (sans compte, erreurs de connexion, profil, hors connexion), adaptés à la nouvelle déconnexion.
- Contrôle avec le **vrai** module Firebase compilé : il se charge et initialise Firestore (`getFirestore`, `doc`) sans erreur ; aucune requête réelle n'a été envoyée.
- Les règles Firestore : `tests/firestore-rules.test.mjs` est écrit (17 vérifications) mais **n'a pas pu être exécuté** (émulateur non téléchargeable). À lancer : `npx firebase-tools emulators:exec --only firestore "node tests/firestore-rules.test.mjs"` après `npm i --no-save @firebase/rules-unit-testing firebase firebase-tools` (Java requis).

### À vérifier une fois Firebase configuré (tests réels)

1. Connexion Google réelle sur Android (Chrome) et en PWA installée.
2. Premier appareil : changer l'horaire, écrire une note, cocher des séances, ajouter un rappel ; vérifier dans la console Firestore le document `users/<uid>/sync/state` et l'état « Synchronisé ».
3. Second appareil (ou navigateur privé) avec le même compte : tout doit être restauré, rappels sans doublon.
4. Mode avion : modifier, constater « Modifications en attente », rétablir le réseau, constater l'envoi.
5. Règles : exécuter le test de l'émulateur, puis essayer depuis la console de lire `users/<autre uid>` (doit être refusé).
6. Deux comptes sur le même téléphone : se déconnecter, se connecter avec un autre compte, vérifier qu'aucune donnée du premier n'apparaît.

### Points d'attention

- Les modifications d'un autre appareil sont appliquées par un rechargement de la page, déclenché au démarrage ou quand l'application passe en arrière-plan ; en cours d'utilisation, un bouton « Appliquer les mises à jour » est proposé pour ne pas interrompre une saisie. Un garde-fou limite à 3 rechargements par minute.
- Une séance cochée est repérée par sa position dans le planning du jour. Si deux appareils modifient le même planning, la version la plus récente gagne et les séances cochées suivent ce planning ; la version écartée est mise de côté, jamais perdue en silence.
- Plusieurs onglets ouverts en même temps sur le même navigateur ne sont pas coordonnés entre eux (les transactions Firestore les protègent côté cloud).
- Un document Firestore est limité à 1 Mo ; l'application s'arrête proprement (erreur affichée, données locales intactes) au-delà de 3000 entrées.
- Suppression définitive du compte et des données cloud : non prévue dans cette mission.

## Refonte visuelle (19 novembre 2026)

Nouveau design d'après l'image de référence, **couleurs d'origine conservées** (variables de `index.html` inchangées).

- `ui.css` (nouveau) : surcharge la feuille de style de `index.html`, chargé juste après. Pour revenir à l'ancien aspect, retirer la balise `<link rel="stylesheet" href="ui.css">`.
- `ui.js` (nouveau, petit) : sépare « date » et « professeur » dans la carte du prochain cours (avec icônes) ; la cloche ramène aux rappels du jour.
- `index.html` : en-tête réorganisé (logo, classe, cloche, avatar), onglet « Rentrée » renommé **« Notes »** (identifiants, notes et liste « à repérer » inchangés), bouton « Cours annulé » renommé « Annuler ce cours » (l'étiquette « Cours annulé » désigne un cours réellement annulé). Aucun autre changement du script principal.
- Compte à rebours **heures, minutes, secondes** conservé dans la carte du prochain cours, ainsi que la frise horaire.
- **Thème Clair / Sombre / Automatique** : le bouton de thème d'origine reste le moteur (même réglage, même enregistrement avec les données de la classe, même synchronisation), mais il est masqué. Le choix se fait dans « Mon compte », section **Apparence**, accessible avec ou sans compte.
- `account.js` : bouton avatar (initiale ou photo) à côté de la cloche, section Apparence.
- `sw.js` : cache `v15`, `ui.css` et `ui.js` ajoutés au précache.
- Tests : `tests/browser/test-ui.py` (28 vérifications : 360, 390 et 768 px, pas de défilement horizontal, thèmes et enregistrement, cloche, onglet Notes, données intactes, annulation et rétablissement d'un cours). Suites existantes rejouées : 28/28 (compte), 33/33 (synchronisation, simulée), 13/13 (fusion).
- Non vérifié : rendu sur de vrais téléphones Android (contrôlé par captures Chrome à 360, 390 et 768 px, thèmes clair et sombre).

### Affinage du design (2 décembre 2026, cache v16)

- L'heure de début du prochain cours s'affiche en grand, en filigrane, derrière le titre de la carte (décoratif, coupé si les animations sont réduites). Les cercles décoratifs ont été retirés.
- Dans la journée en cours, un cours terminé est atténué et marqué « Terminé » (classe `past`, posée par `ui.js` toutes les 30 secondes). Le cours en cours garde son contour renforcé.
- Formes plus sobres : cours, jours et cartes à filet fin au lieu d'ombres ; navigation de semaine à plat.
- Tests : `tests/browser/test-ui-clock.py` (horloge simulée, 11 vérifications). Suites rejouées : 28, 28, 33 et 13 réussies.

## Mission 3 (non commencée)

Pages « À propos de Ma semaine » et « Le développeur ». À placer de préférence dans le menu secondaire « Mon compte » ou un menu Paramètres cohérent.

## Menu du bas fluide (cache v17)
- Pastille avec ressort (courbe iOS, léger dépassement), retour instantané à l'appui, rebond de l'icône, matière translucide (flou + saturation).
- Glisser le doigt d'un onglet à l'autre : suivi 1:1, résistance élastique aux bords, projection de l'élan au relâchement.
- `prefers-reduced-motion` et `prefers-reduced-transparency` respectés. Testé en simulation (clic, glissé, retour).

## Animation d'ouverture (cache v18)
- Écran d'accueil bref (~1 s) : icône qui apparaît avec un ressort, nom de l'appli, puis fondu léger vers l'écran. Les cartes de l'accueil attendent la fin pour entrer.
- Désactivée si l'appareil demande moins d'animations ; si le script échoue, l'écran se retire seul (animation CSS).

## Finition générale façon Apple (cache v19)
- Retour tactile instantané (léger rétrécissement) sur boutons, jours, flèches, commutateurs, puis retour en ressort.
- Feuilles (compte, import…) : arrivée en ressort, voile flou, poignée, et glisser vers le bas pour fermer (suivi 1:1, élan projeté, retour si le geste est court).
- Changement de jour : les cours arrivent l'un après l'autre.
- Titres resserrés, petits textes légèrement aérés ; modes « moins de mouvement », « moins de transparence » et « contraste élevé » respectés.
- Tests : 33 + 28 + 11 simulés OK ; glissé de la feuille testé (fermeture et retour). Le test d'unité du cache attend encore v16 (à mettre à jour).

## Identité A « Bleu encre » (cache v20)
- Bandeau « prochain cours » en bleu de l'application (clair et sombre), compte à rebours en très grand (h / min / s), cours posé dans une carte blanche avec une barre de la couleur de la matière.
- Barre du bas en bleu encre avec pastille bleue (thème sombre : verre sombre). Couleurs d'origine conservées.
- Tests simulés : 28/28, 11/11, 27/28 → 28/28 après mise à jour de l'attente du cache.

## Améliorations v24 fusionnées (cache v25)
- Repris du zip v24 : échelle de tailles/rayons (--fs-*, --r-*), animations plus courtes (courbe `--ease-out`), `splash.css` (ouverture ≈ 600 ms), actions au clavier sans animation, titre « Ma semaine » plus discret, survols seulement avec souris, zones tactiles de 44 px.
- Conservé de l'identité A « Bleu encre » (v20) : bandeau bleu, carte du cours, barre du bas encre (le zip v24 ne les contenait pas, je les ai remis par-dessus).
- Changement de comportement : les secondes du compte à rebours n'apparaissent que dans les 10 dernières minutes (v24). Pour les remettre en permanence, retirer la règle `.count.no-secs .secs{display:none}` de ui.css.
- Filigrane de l'heure de début retiré (v24). Tests : 28/28, 11/11, 28/28.

## Nouvel horaire (PDF « Horaires L1 LMD 2026-2027 », à partir du mardi 8 décembre 2026, cache v26)
- Matières : Électricité (Pr. Onema), Algorithmique (Pr. Mayala), MTU (Pr. Kapenga), Informatique générale (Pr. Kabeya), Analyse infinitésimale (Pr. Nteba). Les anciennes matières (Anglais, Statistique, Logique, E.O.E) sont retirées.
- Créneaux : 08h30-10h30, 10h30-12h30, 13h30-15h30, 15h30-17h30 (le dernier finissait à 17h00).
- Classe A (K11 et K26) : mar Élec. ; mer Algo + Analyse ; jeu MTU + Élec. ; ven Info + Analyse ; sam MTU + Algo. Classe B (K12 et Cave A) : mar Algo + Analyse ; mer MTU + Élec. ; jeu Algo + Analyse ; ven MTU + Info ; sam Élec. Lundi : pas de cours.
- Semaine 1 = lundi 7 décembre 2026 (le lundi est vide, l'horaire commence le mardi 8).
- Plan d'étude du soir, liste de questions, import par photo (matières et noms de professeurs), classe « Mon horaire » : mis à jour.
- À vérifier : la règle des salles (une salle les jours pairs, l'autre les jours impairs) vient de l'ancien horaire ; le PDF ne dit pas quelle salle sert quel jour.
- Les séances cochées et les cours annulés de l'ancien horaire ne correspondent plus aux nouvelles semaines.

## Photos de cours (cours.js, cache v27)
- Onglet Notes, carte « Photos de cours » : photo (appareil ou galerie) → lecture du texte sur le téléphone (Tesseract français local, le même que l'import d'horaire) → texte modifiable → rangé par matière (Électricité, Algorithmique, MTU, Informatique générale, Analyse infinitésimale, Autre).
- Stockage local uniquement : texte dans `ma-semaine-cours` (localStorage), photos réduites (1800 px, JPEG) dans IndexedDB `ma-semaine-photos`. Non synchronisé avec le compte, volontairement (taille des photos).
- Ce n'est pas une IA : lecture de texte seulement. Écriture à la main et formules mal lues. Étape 2 possible : vraie IA via un petit serveur (voir discussion).
- Test simulé (Chrome) : photo de texte imprimé lue correctement, enregistrement, rechargement, réouverture, suppression. Pas testé sur un vrai téléphone ni sur de l'écriture à la main.

## Photos de cours : meilleure lecture (cache v28)
- Prétraitement de l'image avant lecture : gris, contraste étiré, fond sombre (tableau) inversé, binarisation locale contre les ombres ; deux lectures (image nette en noir et blanc, image en gris) et on garde celle dont la confiance est la plus haute ; nettoyage des lignes de bruit.
- Boutons « Pivoter la photo » et « Relire autrement » (inverse le choix fond sombre/clair).
- Mesure (images de test synthétiques, Chrome) : feuille avec ombre, bruit et rotation 56 % → 92 % de ressemblance ; tableau vert 97 % → 97 % (déjà bien lu avant) ; grande photo à petit texte 96 % → 97 %. Sur la feuille ombrée, la ligne avec des formules reste mal lue. L'écriture à la main n'est pas testée et reste hors de portée de ce lecteur.

## Stabilisation mobile, phase 1 (cache v29, branche phase1-mobile, non publiée)
Demande : cahier des spécifications du 22 décembre 2026. Rien n'est publié avant accord.

Problèmes confirmés par mesure (Chrome simulé, 360 à 768 px) et corrigés :
- P0 : le minuteur collé en bas (125 px) recouvrait la liste des séances. Il est maintenant en haut de l'onglet Étude, dans le flux ; en marche, le temps restant s'affiche sur l'onglet Étude du menu (ui.js, un seul minuteur).
- P0 : le dimanche, « aujourd'hui » marquait le dimanche suivant dans Étude. L'onglet Étude montre la semaine qui contient la date du jour ; Horaire montre la semaine de cours à venir (« à venir »).
- P1 : appli ouverte à minuit, la date et la semaine ne changeaient pas.
- P1 : l'en-tête affichait le jour consulté ; il affiche la date du jour.
- P1 : après la semaine 20, « en cours » et « aujourd'hui » étaient annoncés à tort.
- P1 : la place réservée en bas ignorait la marge système (safe area) ; elle suit la hauteur réelle du menu.
- P2 : deux cibles tactiles sous 44 px (« Annuler ce cours », délai du rappel).

Libellés : « Cours du … au … » (lundi à samedi) et « Révision du … au … » (lundi à dimanche).
Clés de stockage et formats inchangés. Tests : test-mobile.py (nouveau) et toute la suite existante.

Limites : le calendrier s'arrête à la semaine 20 ; non testé sur un vrai téléphone ni avec un vrai Firebase ; règles Firestore non testées (pas d'émulateur).

### Validation avant publication (24 décembre 2026)
- Huit captures du téléphone (version en ligne) comparées au rendu de la branche à la même taille (360 × 764) et à la même date.
- Trouvé et corrigé : la pastille du menu restait décalée sur Étude et Notes (et dépassait sur Notes) car le glissement d'écran élargissait la page.
- Trouvé et corrigé : à la mise à jour, la copie hors ligne pouvait reprendre un ancien `index.html` gardé 10 minutes par le navigateur (`sw.js`, `cache: "reload"`).
- Données : test-upgrade.py (ancienne version puis nouvelle, même adresse) : stockage local et photos identiques.
- Horaire des deux classes conforme au PDF. La règle des salles (jours pairs/impairs) n'est PAS dans le PDF : à confirmer, non modifiée.
- Non corrigé, à décider : titre « Mes notes de la première semaine » ; fichiers du lecteur de photo retéléchargés après chaque nouvelle version ; calendrier limité à 20 semaines (jusqu'au 24 avril 2027).

## Phase 2 : notes, rappels, photos (cache v30, branche phase2-features, non publiée)

**Fait**
- « Mes notes personnelles » : ancienne note inchangée ; notes par matière (création, modification, recherche, suppression confirmée, enregistrement automatique).
- Rappels : modification, date et heure facultatives, catégories, liste « Tous mes rappels ».
- Photos : date de prise de vue (si la photo la contient), plein écran, partage, vignettes.
- Lecteur de photos conservé entre les mises à jour (cache `ma-semaine-lecteur-1`).
- Correction : données non envoyées perdues après déconnexion puis reconnexion sans réseau (défaut présent aussi sur `main`).
- Correction : la confirmation de suppression d'une photo pouvait s'appliquer à la photo ouverte ensuite.

**Données ajoutées** (formats existants inchangés ; aucune règle Firebase modifiée)
- `ma-semaine-notes`, `ma-semaine-rappels-infos` : sur le téléphone seulement ; mises de côté par compte à la déconnexion.
- Jour `sans-date` dans les rappels ; champ facultatif `shot` des fiches photo ; vignettes `t:<id>` dans IndexedDB.

**Limites connues**
- Notes par matière, catégories et heures ne sont pas synchronisées ni incluses dans une sauvegarde.
- Avec deux téléphones sur le même compte : changer la date d'un rappel pendant qu'il est modifié sur l'autre (avant synchronisation) peut perdre la modification de l'autre.
- Aucune notification pour l'heure d'un rappel.
- La recherche ne porte pas sur l'ancienne note générale.
- Des notes écrites sans compte rejoignent le compte qui se connecte ensuite ; les photos restent visibles après déconnexion (comme avant).

**Non fait** : calendrier et salles (voir `PROPOSITION_CALENDRIER_SALLES.md`), export de sauvegarde, essais sur un vrai téléphone.
