# Registre de Présence Chauffeurs Belinga

Registre numérique « Registre de présence journalière au poste » (remplace la fiche papier « Course Attendance Sheet »)
(prise de service quotidienne des chauffeurs VL, Fortescue Belinga).
Prompt de référence : `C:\Users\HP\Documents\application de fiche de presence.txt`.

## Avancement

| Étape | Contenu | État |
|---|---|---|
| 1 | Schéma de base de données + RLS + tâches planifiées | **Terminée, 176 tests OK** |
| 2 | Compte par code PIN (au lieu de l'OTP SMS), inscription avec photo, liaison du téléphone, validation par le coordinateur | **Terminée, 73 tests OK** |
| 3 | Fiche du jour et signature (en ligne puis hors ligne), fiche au format papier, historique | **Terminée** (voir étape 4) |
| 4 | Tableau de bord coordinateur en temps réel (indicateurs, listes, actions tracées, archives, impression A4) | **Terminée** (voir étape 5) |
| 5 | Exports Excel (exceljs) puis Google Sheets (Drive du coordinateur) | **Terminée** (103 tests d'export ; navigateur 164 OK) |
| 6 | Régularité, anomalies et alertes (écran Régularité, notifications sur téléphone) | **Terminée** (test-notif 67, test-sql 184, navigateur 185) |
| 7 | Tests de bout en bout, README, guides d'une page, données de démonstration, `.env.example` | **Terminée** (630 tests : sql 184, auth 73, export 104, notif 67, démo 17, navigateur 185) |
| v0.8.0 | Chauffeurs ambulanciers sur 5 sites (rotations 14 j / 7 j, postes de jour et de nuit, contrôle GPS par site, relèves, couverture, planning) | **En ligne depuis le 07/12/2026** (sql 184, ambu 82, auth 73, export 104, notif 67, démo 23, navigateur 185 + 49) |

## Arborescence

```
registre-presence-belinga/
├─ app/                            application (React + Vite + TypeScript + Tailwind)
│  ├─ index.html, public/          manifeste, icônes, logo (assets/logo.png), modèles de visage (models/)
│  ├─ sw-modele.js                 modèle du service worker (la liste des fichiers est ajoutée à la construction)
│  └─ src/
│     ├─ App.tsx                   aiguillage selon l'état du compte
│     ├─ lib/                      supabase, compte (PIN), appareil, visage, heure ; signature (file hors ligne),
│     │                            idb (base du téléphone), horloge (heure serveur), jour, gps, son, cache
│     ├─ components/               en-tête officiel, boutons, caméra (vivacité), pavé de signature, fiche papier
│     └─ pages/                    connexion, PIN, consentement, inscription, attente, téléphone, accueil,
│                                  signer, fiche, historique, coord/
├─ supabase/
│  ├─ migrations/0001 … 0008       base de données (0005 = comptes PIN + stockage privé, 0006 = search_path, 0007 = exports, 0008 = régularité et notifications)
│  ├─ functions/presence-notifier/ notifications Web Push (webpush.ts, traitement.ts, index.ts)
│  ├─ functions/presence-export/   rapports Excel + Google (excel.ts, google.ts, traitement.ts, index.ts, deno.json)
│  └─ functions/presence-auth/     création de compte, connexion par PIN, blocage, réinitialisation
│  └─ demo/donnees_demo.sql        données de démonstration FICTIVES (11 chauffeurs Infratec, 14 jours) — base de test uniquement
├─ docs/                           guides d'une page : guide-chauffeur et guide-coordinateur (.html à imprimer, .pdf)
├─ tests/                          base locale PGlite, faux Supabase, tests SQL / serveur / export / notifications /
│                                  démonstration / navigateur Edge (Playwright)
├─ outils/                         demo.mjs (démonstration sur le PC), extraction du logo, icônes
├─ .env.example                    liste commentée des secrets (sans aucune vraie valeur)
├─ vite.config.ts, tsconfig.json, package.json
```

## Tester

```
cd C:\Projets\registre-presence-belinga
npm install
npm test            (ou séparément, conseillé sur ce PC : test:sql, test:auth, test:export, test:notif, test:demo, test:ambu, test:app)
npm run dev         (aperçu sur le PC : http://localhost:5173, branché sur la VRAIE base)
npm run build && npm run demo   (démonstration complète sur le PC, données fictives, sans la vraie base)
```

Tous les tests utilisent une base locale en mémoire et un faux Supabase : la vraie base n'est jamais touchée.
`test:app` ouvre Edge en format téléphone (390 px et 360 px), avec une fausse caméra.
`test:export` exécute la vraie fonction d'export avec un faux Google et relit les Excel produits ; il laisse deux
exemples à ouvrir dans `tests/captures/exemple-*.xlsx` (données fictives).

## Cycle quotidien (heure du Gabon, calculée par le serveur)

| Heure | Action | Fonction | pg_cron (UTC) |
|---|---|---|---|
| 03h00 | Fiche du jour créée (PREPAREE), code `PRES-VL-AAAAMMJJ` | `creer_fiche_du_jour()` | `0 2 * * *` |
| 05h00 | Ouverture + notification aux chauffeurs (Libreville : signature à partir de 06h00) | `ouvrir_fiche()` | `0 4 * * *` |
| 05h30 / 06h15 | Rappel aux non-signés des autres sites / de Libreville + alerte coordinateur | `rappel_non_signes()` | `30 4 * * *`, `15 5 * * *` |
| 08h00 | Clôture, absents, rapport en file, scores | `cloturer_fiche_et_exporter()` | `0 7 * * *` |
| Dim. 19h00 | Rapport hebdomadaire en file | `programmer_rapport_hebdomadaire()` | `0 18 * * 0` |
| toutes les 5 min | Rattrapage de toute échéance manquée + relance des envois | `tic()` | `*/5 * * * *` |

Toutes ces fonctions peuvent être rejouées sans créer de doublon. La signature déclenche aussi `tic()` :
une signature à 10h00 est refusée même si la tâche de clôture n'est pas encore passée.

## Choix faits (informations manquantes dans le prompt)

1. **Schéma dédié `presence`** : les noms de tables du prompt (`chauffeurs`, `fiches`…) sont gardés sans risque
   de collision avec les autres applications du même projet Supabase. Il faudra ajouter `presence` aux
   « Exposed schemas » de l'API Supabase (Settings › API).
2. **Seuil de retard : 06h00** (paramètre `heure_seuil_retard`, modifiable par l'administrateur).
3. **Zone GPS désactivée par défaut** : le centre (1.0890, 13.1950) et le rayon (12 km) sont à confirmer sur le site
   avant de l'activer.
4. **Signature uniquement par la fonction serveur `signer()`** : aucun droit d'écriture directe sur les présences.
   L'heure enregistrée est toujours celle du serveur.
5. **Refus métier sans erreur** : `signer()` renvoie `{ ok, code, message }` ; la limitation à 10 tentatives
   par minute est ainsi bien comptée.
6. **Hors ligne** : accepté jusqu'à 72 h après la signature (paramètre). Signée avant 10h00 mais reçue après →
   « Hors ligne à vérifier ». Refusée si l'heure du téléphone est hors de la fenêtre, ou antérieure à la
   validation du compte. Une heure de téléphone reculée, en avance, ou qui ne suit pas le temps réellement
   écoulé (horloge monotone) est signalée « À vérifier ».
7. **Empreinte d'intégrité hors ligne** (SHA-256) : elle détecte une donnée abîmée ou modifiée par erreur, mais
   pas un fraudeur averti (pas de secret possible dans le téléphone). Les vrais garde-fous restent l'heure serveur,
   la fenêtre horaire et la vérification par le coordinateur.
8. **Score du visage** : calculé par le téléphone (face-api.js). Il ne peut pas être garanti à 100 % ; c'est pourquoi
   un score faible ou absent ne bloque pas mais marque « À vérifier », et le coordinateur voit le selfie et la
   photo du profil côte à côte.
9. **Score de régularité sur 100** = présence 30 j × 0,65 + ponctualité 30 j × 0,25 + 10 points sans anomalie
   (−2 par type d'anomalie). Les jours justifiés ne comptent pas. Régulier ≥ 85, À surveiller 60–84, Irrégulier < 60.
10. **Réouverture** : fiche du jour seulement, 12 h au plus, motif obligatoire. Un chauffeur validé pendant la
    réouverture peut signer mais n'est pas compté absent.
11. **Panne du serveur toute la matinée** : la fiche est créée puis clôturée au retour ; les signatures faites
    hors ligne pendant la panne sont acceptées « à vérifier ».

## Étape 2 : choix faits

Décisions de l'utilisateur (06/12/2026) : base **Flottemine**, connexion par **code PIN gratuit** (pas de SMS),
logo tiré de la photo de la fiche papier.

12. **Code PIN** à 6 chiffres, refusé s'il est trop simple (123456, 111111, 121212…). Il n'est jamais stocké :
    la fonction serveur en tire un mot de passe fort avec un secret serveur (`PRESENCE_PIN_SECRET`).
    5 codes faux en 15 minutes = numéro bloqué 15 minutes. Code oublié : le coordinateur donne un code
    provisoire (à remettre en main propre), que le chauffeur doit changer à la connexion suivante.
13. **Photo** : caméra avant en direct uniquement (pas de galerie). Contrôles faits dans le téléphone : un seul visage,
    assez proche, lumière correcte, image nette. L'empreinte du visage (128 nombres) sert à la signature (étape 3).
14. **Téléphone lié** : identifiant aléatoire créé au premier lancement (gardé en double dans le téléphone).
    Si le chauffeur vide les données du navigateur ou change de téléphone, le coordinateur doit valider le nouveau.
15. **Coordinateurs** : connexion avec leur compte e-mail Flottemine ; ils doivent être ajoutés dans `presence.gestionnaires`.
16. **Logo** : découpé dans la photo de la fiche (`outils/extraire-logo.py`). Un fichier officiel de l'entreprise
    serait plus net : il suffira de remplacer `app/public/assets/logo.png`.

## Étape 3 : choix faits

17. **Signature en 3 gestes** : « Je signe ma présence » → selfie pris tout seul après un contrôle de vivacité
    (regarder de face, tourner la tête, revenir de face : une photo imprimée ne peut pas le faire) → signature au
    doigt + « Valider ». Le bouton n'apparaît qu'entre l'ouverture et la clôture (heure du serveur).
18. **Ressemblance du visage** : score = 1 − distance face-api (0 à 1). Seuil par défaut **0,45** (= distance 0,55,
    valeur habituelle « même personne »). En dessous : présence acceptée mais « À vérifier ». Modifiable par l'admin.
19. **Pièces obligatoires** : le serveur refuse une signature si le selfie et la signature n'ont pas été réellement
    déposés dans le stockage privé (`presence-photos`, `presence-signatures`, dossier du chauffeur).
20. **Hors ligne** : l'application est gardée dans le téléphone (service worker : code, logo, modèles de visage).
    Sans réseau, la signature (selfie + dessin) est gardée dans le téléphone (IndexedDB) avec l'heure du téléphone,
    la dernière heure du serveur connue et une empreinte d'intégrité. Elle part toute seule au retour du réseau
    (événement « réseau revenu », toutes les 2 minutes, et à chaque ouverture). L'heure affichée ensuite est l'heure
    de signature (pas l'heure de réception). Sans réseau, toute demande au serveur abandonne au bout de 10 s
    (immédiatement si le téléphone sait qu'il est hors ligne) ; une session expirée est gardée pour signer.
21. **Déconnexion** : efface les informations gardées pour le mode hors ligne (téléphone parfois partagé) ;
    une signature pas encore envoyée reste et partira à la prochaine connexion du même chauffeur.
22. **Fiche au format papier** : même présentation que la feuille « Course Attendance Sheet » (titre bilingue,
    logo, Titre / Localisation / Code de l'événement, Date / Start Time / End Time, colonnes bilingues), imprimable
    en A4 portrait. Le chauffeur ne voit que sa ligne (règles de la base).

## Étape 4 : choix faits

23. **Trois onglets** : « Aujourd'hui » (tableau de bord), « Chauffeurs » (validations, avec une pastille du nombre
    en attente), « Fiches et rapports » (archives, impression A4, rapports, journal des 50 dernières actions).
24. **Temps réel** : Supabase Realtime sur les présences, fiches, justifications, alertes, chauffeurs ; plusieurs
    changements rapprochés = un seul rechargement. Filet de sécurité si le temps réel est coupé (réseau du site) :
    actualisation toutes les 15 s et au retour sur l'onglet. Le point vert/orange indique le mode.
25. **Taux de présence** = signés ÷ (attendus − justifiés). Les « À vérifier » comptent comme signés.
26. **Actions tracées** dans une fenêtre avec **motif obligatoire** (≥ 3 caractères) : valider/rejeter une signature,
    justifier une absence (congé, maladie, repos, mission, autre) et annuler une justification, présence manuelle
    (case « en retard »), réouverture de la fiche du jour (heure de fin proposée : dans 1 h ; 12 h au plus).
    Tout passe par les fonctions serveur existantes (contrôle du rôle, journal d'audit) : aucune nouvelle migration.
27. **Heure affichée** d'une signature hors ligne = heure du téléphone, partout (listes, fiche papier, archives).
    Une signature rejetée n'apparaît plus sur la fiche papier (ni dessin ni heure).
28. **Impression** : seule la fiche papier sort (le reste de l'écran est masqué à l'impression).

## Étape 5 : choix faits

29. **Une seule fonction serveur `presence-export`** : produit les rapports (Excel toujours, puis Google si connecté)
    et gère la connexion Google. Les données sont calculées en SQL (`presence.donnees_rapport`) : la fonction ne fait
    que la mise en forme. Le même code tourne dans les tests (Node) avec un faux Google.
30. **Appel par la base sans clé service** : la migration 0007 crée elle-même un secret d'appel aléatoire dans le
    Vault (`presence_secret_appel`) ; pg_net l'envoie dans l'en-tête `x-presence-secret`. Personne n'a à copier la
    clé service_role. Seul secret Vault à créer : `presence_url_fonctions` (adresse, pas un secret).
31. **Google Sheet = Excel converti par Google Drive** (même fichier, même mise en forme). Portées demandées :
    `drive.file` et `spreadsheets` uniquement (l'application ne voit que les fichiers qu'elle a créés). Le jeton
    durable est rangé chiffré dans le Vault (`presence_google_<id>`), jamais dans une table.
32. **Dossiers Drive** : `Registre Présence Belinga/AAAA/MM - Mois/` (année et mois de la fin de période).
    Fichiers : `Présence VL - AAAA-MM-JJ` et `Présence VL - Semaine SS (JJ/MM au JJ/MM)`, en Google Sheet + `.xlsx`.
33. **Contenu** : journalier = « Fiche » (modèle papier, signatures en images, A4 portrait) + « Synthèse » (totaux,
    taux, absents avec téléphone, retards, à vérifier, justifiés). Hebdomadaire = « Matrice » (P / R / V / J / A ;
    V = à vérifier, ajouté), « Régularité », « Graphiques », « Détail ». Couleurs vert / orange / rouge / bleu en dur
    ET en mise en forme conditionnelle. exceljs ne sait pas dessiner de graphique : l'Excel a des barres de données,
    le Google Sheet reçoit 2 vrais graphiques (API Sheets). Pas de photo des chauffeurs dans les rapports (données
    personnelles qui partent dans un Drive ; la photo reste dans l'application).
34. **Nouveaux essais** : Excel impossible → 2, 4, 8… min (6 h max), « Échec » + alerte grave après 8 essais.
    Google en panne → l'Excel reste téléchargeable, nouvel essai 2, 4, 8… min puis une fois par jour.
    Google non connecté → Excel seul, nouvel essai toutes les 6 h et immédiatement à la connexion.
    Accès Google retiré → compte marqué révoqué + alerte « Reconnectez Google Drive ».
35. **Rapport refait après une correction** (validation, justification… après 10h00) : la nouvelle version remplace
    l'ancienne dans le Drive (pas de doublon) ; le lien change.
36. **Prévenir le coordinateur** : alerte dans le tableau de bord + ligne dans la file `notifications` (l'envoi push
    et e-mail sera branché avec les notifications, étape 6).

### Configurer Google (une fois, par l'administrateur, compte Google de l'entreprise)

1. https://console.cloud.google.com → créer un projet « Registre présence Belinga ».
2. « API et services » › « Bibliothèque » : activer **Google Drive API** et **Google Sheets API**.
3. « Écran de consentement OAuth » : type **Externe**, nom « Registre de présence Belinga », e-mail d'assistance ;
   portées : `.../auth/drive.file` et `.../auth/spreadsheets` ; **Publier l'application** (sinon l'accès expire
   au bout de 7 jours en mode « Test »).
4. « Identifiants » › « Créer » › **ID client OAuth** › « Application Web » ;
   URI de redirection autorisé : `https://pgoesbhdbmnjscmvsflv.supabase.co/functions/v1/presence-export`.
5. Supabase › Edge Functions › Secrets : `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` (copiés depuis Google,
   à saisir soi-même, jamais par message).
6. Dans l'application : « Fiches et rapports » › **Connecter mon Google Drive**.

## Étape 6 : choix faits

37. **Le calcul existait déjà** (étape 1, `presence.recalcul_scores_regularite`, après chaque clôture de 10h00) :
    score sur 100 = présence 30 j × 0,65 + ponctualité 30 j × 0,25 + 10 points sans anomalie (−2 par anomalie) ;
    Régulier ≥ 85, À surveiller 60-84, Irrégulier < 60 ; « Nouveau » tant qu'il n'y a aucune fiche clôturée.
    Anomalies : absences répétées le même jour de la semaine (≥ 3 et au moins la moitié), signatures dans les
    15 dernières minutes (≥ 3 en 30 j), visage peu ressemblant (≥ 2), hors zone, heure du téléphone suspecte,
    position GPS simulée, même téléphone que d'autres chauffeurs. Alertes : 3 absences en 7 jours, passage en Irrégulier.
38. **Écran « Régularité »** (onglet du coordinateur) : du score le plus bas au plus haut, filtres par classement,
    entreprise et nom ; fiche de chaque chauffeur avec les 90 derniers jours en couleurs, absences par jour de la
    semaine, anomalies, dernières alertes, boutons Appeler / WhatsApp ; bouton « Recalculer maintenant ».
39. **Notifications sur le téléphone (Web Push, gratuit, sans SMS)** : chaque utilisateur les active lui-même
    (bouton sur l'accueil du chauffeur et sur le tableau de bord). Chauffeurs : ouverture de la fiche (04h00) et
    rappel de 09h30. Coordinateurs : alertes graves, inscriptions et changements de téléphone à valider.
    Sur iPhone : seulement si l'application est ajoutée à l'écran d'accueil (limite d'Apple, message affiché).
40. **Clés de notification (VAPID)** créées par la fonction `presence-notifier` à son premier appel et rangées
    dans le Vault : personne n'a de clé à copier. Contact VAPID = adresse de l'application (aucun e-mail).
41. **Envoi** : toutes les 5 minutes s'il y a quelque chose à envoyer ; 3 essais puis alerte à l'administrateur ;
    téléphone désinstallé → abonnement retiré ; message de plus de 6 h non envoyé → abandonné (plus utile) ;
    au plus 5 téléphones par compte. Le chiffrement (RFC 8291) est écrit sans bibliothèque et vérifié par le test.

## Étape 7 : tests, guides et démonstration

42. **Données de démonstration** (`supabase/demo/donnees_demo.sql`) : entreprise « Infratec (INF) », superviseur
    « Gregory », 11 chauffeurs **inventés** (matricules `DEMO-INF-01` à `11`, téléphones `066 00 00 01` à `11`,
    aucun nom de la vraie fiche papier) et les 14 jours précédant aujourd'hui, avec des profils différents :
    01-05 réguliers, 06 souvent en retard, 07 absent tous les lundis, 08 signe à la dernière minute,
    09 en congé justifié 3 jours, 10 absent 9 jours sur 14 (Irrégulier, alerte), 11 deux signatures « à vérifier ».
    Le script **refuse de tourner si la base contient de vrais chauffeurs** : il n'est pas fait pour Flottemine.
43. **Démonstration sur le PC** (`npm run build` puis `npm run demo`) : l'application complète tourne sur
    http://127.0.0.1:5180 avec une base en mémoire chargée des données ci-dessus (rien n'est envoyé vers la vraie
    base ni vers Google ; tout s'efface à l'arrêt). Option `npm run demo -- --heure 07:30` pour choisir l'heure
    du Gabon simulée (5 chauffeurs ont déjà signé le jour même).
    Coordinateur : `coordinateur@demo.local` / `Demo-Belinga-2026`. Chauffeurs : `066 00 00 01` à `11`, code PIN
    `274913` ; au premier passage, « Demander la validation de ce téléphone » puis « Actualiser » (validé tout
    seul en démonstration). Ces identifiants n'existent que dans la démonstration.
44. **Guides d'une page** dans `docs/` : `guide-chauffeur` (installer, créer son compte, signer, hors ligne,
    problèmes courants) et `guide-coordinateur` (journée type, les 4 onglets, règles). Fichiers HTML à imprimer
    (A4, une page chacun, vérifié) et PDF prêts à distribuer.
45. **`.env.example`** : la liste commentée des secrets ; les vraies valeurs se saisissent dans Supabase, jamais dans le dépôt.

### Installer l'application sur un téléphone Android

1. Ouvrir **Chrome** et aller sur https://belinga-logistique.github.io/registre-presence/
2. Menu **⋮** › **« Ajouter à l'écran d'accueil »** (ou « Installer l'application ») › **Installer**.
3. L'icône **Présence VL** apparaît sur l'écran d'accueil : toujours ouvrir l'application par cette icône
   (elle s'ouvre en plein écran et fonctionne hors ligne après la première ouverture).
4. À la première signature, autoriser la **caméra** et la **position** ; sur l'accueil, « Activer les notifications ».
5. Mises à jour : automatiques à l'ouverture suivante, rien à réinstaller.

iPhone : Safari › Partager › « Sur l'écran d'accueil » (indispensable pour les notifications).
Coordinateur : même adresse suivie de `#/coordinateur`, sur PC ou téléphone.

### Critères d'acceptation (prompt §15) et tests qui les vérifient

| Critère | Vérifié par |
|---|---|
| 03h00 : fiche du jour, identique au modèle papier | test-sql (cycle d'une journée), test-app (fiche au format papier, captures) |
| 04h00-10h00 : une seule signature par chauffeur actif | test-sql (03h59 refusé, 04h00 accepté, double signature refusée, RLS) |
| Après 10h00 : signature refusée par le serveur | test-sql (09h59 accepté, 10h00 et 10h01 refusés, réouverture) |
| 10h00 : Google Sheet + Excel du jour dans le Drive | test-export (vraie fonction, faux Google, contenu de l'Excel relu) |
| Coordinateur : qui a signé ou non, en temps réel, photo et téléphone | test-app (deux navigateurs, tableau de bord mis à jour) |
| Score de régularité et alertes | test-sql (formule et seuils), test-notif, test-demo (profils variés) |
| Dimanche 19h00 : rapport hebdomadaire Sheets + Excel | test-sql (18h59 / 19h00), test-export |
| Signature hors ligne synchronisée et marquée | test-sql (« Hors ligne à vérifier »), test-app (réseau coupé puis rétabli) |
| Aucune erreur de console, aucun test en échec | test-app (erreurs de la page relevées), tous les groupes au vert |

Seules les étapes qui dépendent du vrai Google et du vrai téléphone (notification reçue, Drive réel) restent à
constater sur le terrain après la configuration ci-dessous.

## Version 0.8.0 : chauffeurs ambulanciers

46. **Qui ?** Chaque chauffeur a un service : `vl` (fiche VL comme avant) ou `ambu`. À l'inscription : « Je suis :
    Chauffeur VL / Chauffeur ambulancier ». Le coordinateur peut changer le service (onglet Chauffeurs, motif obligatoire).
47. **Sites** (`presence.sites`) : Belinga, Batouala, Fly Camp, Makokou, Ikei Boka Boka, avec centre GPS et rayon,
    repris de l'application Localisation Chauffeurs. **Fly Camp n'a pas encore de coordonnées** : un administrateur
    les saisit dans l'onglet Ambulanciers (« Modifier la zone GPS », on peut coller « lat, lon » depuis Google Maps).
48. **Rotations** (`presence.rotations`) : le coordinateur saisit la date d'entrée, le site et le poste (jour ou nuit) ;
    la sortie est calculée (entrée + 14 jours) sauf si on la donne ; le retour = sortie + 7 jours. Sans nouvelle saisie,
    les cycles suivants sont projetés automatiquement (« dates calculées »). Barre de progression sur le téléphone
    de l'ambulancier et dans l'onglet Ambulanciers (orange à 3 jours de la sortie).
49. **Deux fiches par jour en plus** (seulement s'il existe un ambulancier actif) : poste de jour `PRES-AMB-J-…`
    (poste 05h30–17h30 : signature de 04h30 à 07h30, retard après 05h45) et poste de nuit `PRES-AMB-N-…` (poste 16h30–06h30 :
    signature de 15h30 à 18h30, retard après 16h45). Horaires corrigés par la migration 0010 (v0.8.1).
    Modifiables ensuite par l'administrateur : onglet Ambulanciers › « Horaires des postes » (début / fin du poste,
    ouverture, retard, rappel, clôture ; bouton « Calculer depuis le début du poste » ; motif obligatoire ; deux plages
    de signature qui se chevauchent sont refusées ; la fiche du jour pas encore ouverte est mise à jour) — migration 0011 (v0.8.2).
54. **Lieux de signature** (v0.9.0, migration 0012) : chaque site a un usage (ambulanciers, chauffeurs VL ou les deux).
    Libreville est ajouté pour les chauffeurs VL. Le lieu où chacun a signé (📍 Belinga, Libreville, « hors des lieux
    prévus ») s'affiche sur la fiche et dans la colonne « Lieu de signature / Signing Location » du rapport Excel.
    Fiche VL › carte « Lieux de signature des chauffeurs VL » : l'administrateur, sur place, touche « 📍 Utiliser ma
    position actuelle » (précision affichée ; au-delà de 50 m, conseil de recommencer à découvert).
    v0.9.1 : ou « Utiliser la position de cette signature » — les chauffeurs relèvent le lieu en signant sur place ;
    l'administrateur choisit une de leurs signatures récentes (30 jours, précision affichée) et la valide.
55. **Fiche VL par lieu** (v0.10.0, migration 0013) : chaque chauffeur VL a un lieu de travail, choisi à l'inscription
    (« Libreville » ou « Autres sites ») et modifiable par le coordinateur (onglet Chauffeurs, motif obligatoire, tracé).
    Autres sites : signature de 05h00 à 05h45 (à l'heure), en retard ensuite. Libreville : de 06h00 à 06h30, en retard
    ensuite, refusée avant 06h00 (« La signature ouvre à 06h00 pour Libreville »). Fermeture à 08h00 pour tous : les
    non-signés deviennent absents. Rappels par lieu (05h30 et 06h15). La fiche (écran, impression, Excel) a une partie
    par lieu ; le tableau de bord montre « Présence par lieu ». Table `lieux_vl` (horaires de Libreville ; les autres
    sites suivent les réglages de la fiche VL). Les chauffeurs déjà inscrits sont dans « Autres sites ».
    Y sont attendus les ambulanciers sur site ce jour-là pour ce poste. La fiche VL est inchangée.
50. **GPS** : position demandée à chaque signature. Sans position → « À vérifier » (GPS absent) ; signée depuis un
    autre site que celui de la rotation → « À vérifier » (autre site, site prévu / détecté affichés) ; hors de tout site
    → « À vérifier » (hors zone). Lien « 📍 Voir sur la carte » (Google Maps) sur le tableau de bord.
51. **Alertes** : site sans ambulancier à la clôture d'un poste (grave) ; relève à prévoir de J-3 au jour de sortie ;
    dépassement (signature alors que la rotation est en repos) ; ambulancier sans rotation saisie.
52. **Rapports** : un Excel par poste (`presence-ambulanciers-jour-AAAA-MM-JJ.xlsx`), lignes classées par site,
    tableau « Couverture des sites » dans la synthèse. **Planning** : bouton « Télécharger le planning » (fichier
    tableur ouvert par Excel : situation du jour, sortie, retour et deux cycles suivants).
53. Migration `0009_ambulanciers.sql` (rejouable) ; les tests `test-ambu.mjs` (base) et `test-app-ambu.mjs`
    (navigateur) couvrent le parcours. Démonstration : 8 ambulanciers fictifs `067 00 00 01` à `08`.

## Mise en ligne

**En ligne depuis le 06/12/2026 (version 0.3.0)** : https://belinga-logistique.github.io/registre-presence/
(dépôt public `belinga-logistique/registre-presence` = contenu de `dist/` seulement ; copie locale
`C:\Projets\belinga-logistique-registre-presence`).

Fait le 06/12/2026 sur Flottemine : migrations 0001 à 0006 appliquées (0002 en trois parties, sans les commentaires),
7 tâches planifiées actives, entreprise « Infratec (INF) » et superviseur « Gregory » créés, fonction `presence-auth`
déployée (verify_jwt désactivé).

Reste à faire (tableau de bord Supabase, par l'utilisateur) :
1. **Exposer le schéma** : Project Settings › Data API › Exposed schemas › ajouter `presence` › Save.
2. **Secret de la fonction** : Edge Functions › Secrets › `PRESENCE_PIN_SECRET` = au moins 32 caractères aléatoires.
   Ne jamais le changer ensuite (tous les codes PIN deviendraient faux).
3. **Premier administrateur** : ligne dans `presence.gestionnaires` (role `admin`) pour un compte e-mail Flottemine existant.
4. Étape 5 : migration 0007, fonction `presence-export` (verify_jwt désactivé, avec `deno.json`), secret Vault
   `presence_url_fonctions` = `https://pgoesbhdbmnjscmvsflv.supabase.co/functions/v1` ; puis la configuration Google
   ci-dessus. Le secret `presence_cle_service` n'est plus utilisé.
5. Étape 6 : migration 0008, fonction `presence-notifier` (verify_jwt désactivé), puis
   `select presence.appeler_edge('notifier')` une fois pour créer les clés de notification.
6. Version 0.8.0 : migration 0009, redéploiement de `presence-export`, publication de l'application ; puis
   coordonnées de Fly Camp et saisie des rotations des ambulanciers.

Mise à jour de l'application : `npm run build`, copier `dist/` dans la copie locale du dépôt public, puis commit + push.
Toute évolution de la base : nouveau fichier `supabase/migrations/00NN_….sql`, testé, puis appliqué avec accord.

## Installation complète (nouveau projet Supabase)

Pour réinstaller ailleurs (Flottemine est déjà installé, voir « Mise en ligne »).

1. **Supabase** : créer un projet ; vérifier que les extensions `pg_cron`, `pg_net` et `supabase_vault` sont actives
   (Database › Extensions).
2. **Base** : SQL Editor › exécuter `supabase/migrations/0001` à `0013` dans l'ordre (ou `supabase db push`).
3. **Vault** : `select vault.create_secret('https://<projet>.supabase.co/functions/v1', 'presence_url_fonctions');`
   (le secret d'appel et les clés de notification sont créés tout seuls).
4. **API** : Project Settings › Data API › Exposed schemas › ajouter `presence` › Save.
5. **Fonctions** : déployer `presence-auth`, `presence-export` (avec son `deno.json`) et `presence-notifier`,
   toutes trois avec **verify_jwt désactivé** (elles vérifient elles-mêmes les droits) :
   `supabase functions deploy presence-auth --no-verify-jwt` (idem pour les deux autres).
6. **Secrets** (Edge Functions › Secrets, voir `.env.example`) : `PRESENCE_PIN_SECRET` (obligatoire, ne plus jamais le
   changer), `PRESENCE_APP_URL`, puis `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (« Configurer Google » ci-dessus,
   en remplaçant l'adresse du projet dans l'URI de redirection).
7. **Notifications** : `select presence.appeler_edge('notifier');` une fois (crée les clés VAPID).
8. **Premier administrateur** : Authentication › Users › Add user (e-mail + mot de passe remis en main propre), puis
   `insert into presence.gestionnaires (user_id, nom, role) select id, 'Nom', 'admin' from auth.users where email = '…';`
9. **Entreprises et superviseurs** : `insert into presence.entreprises (nom, code_court) …` et `presence.superviseurs`.
10. **Application** : mettre l'adresse et la clé publiable du projet dans `app/src/config.ts`, `npm run build`,
    publier le dossier `dist/` (GitHub Pages ou tout hébergement statique en HTTPS).
11. **Base de démonstration seulement** : SQL Editor › `supabase/demo/donnees_demo.sql` (refusé sur une base qui a de vrais chauffeurs).
