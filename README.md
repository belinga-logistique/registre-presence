# Registre de Présence Chauffeurs Belinga

Registre numérique de la fiche papier « Feuille de présence au cours / Course Attendance Sheet »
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
| 7 | Tests de bout en bout, guide, données de démonstration | À faire |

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
├─ tests/                          base locale PGlite, faux Supabase, tests SQL / serveur / navigateur Edge
├─ outils/                         extraction du logo depuis la photo de la fiche, icônes
├─ vite.config.ts, tsconfig.json, package.json
```

## Tester

```
cd C:\Projets\registre-presence-belinga
npm install
npm test            (ou séparément, conseillé sur ce PC : test:sql, test:auth, test:export, test:notif, test:app)
npm run dev         (aperçu sur le PC : http://localhost:5173)
```

Tous les tests utilisent une base locale en mémoire et un faux Supabase : la vraie base n'est jamais touchée.
`test:app` ouvre Edge en format téléphone (390 px et 360 px), avec une fausse caméra.
`test:export` exécute la vraie fonction d'export avec un faux Google et relit les Excel produits ; il laisse deux
exemples à ouvrir dans `tests/captures/exemple-*.xlsx` (données fictives).

## Cycle quotidien (heure du Gabon, calculée par le serveur)

| Heure | Action | Fonction | pg_cron (UTC) |
|---|---|---|---|
| 03h00 | Fiche du jour créée (PREPAREE), code `PRES-VL-AAAAMMJJ` | `creer_fiche_du_jour()` | `0 2 * * *` |
| 04h00 | Ouverture + notification aux chauffeurs | `ouvrir_fiche()` | `0 3 * * *` |
| 09h30 | Rappel aux non-signés + alerte coordinateur | `rappel_non_signes()` | `30 8 * * *` |
| 10h00 | Clôture, absents, rapport en file, scores | `cloturer_fiche_et_exporter()` | `0 9 * * *` |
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

Mise à jour de l'application : `npm run build`, copier `dist/` dans la copie locale du dépôt public, puis commit + push.
Toute évolution de la base : nouveau fichier `supabase/migrations/00NN_….sql`, testé, puis appliqué avec accord.

## Installation complète (rappel)

1. pg_cron et pg_net : déjà actifs sur Flottemine (vérifié le 06/12/2026).
2. Exécuter les migrations 0001 à 0005 dans l'ordre.
3. Créer les deux secrets du Vault : `presence_url_fonctions` et `presence_cle_service` (voir 0004).
4. Ajouter `presence` aux schémas exposés de l'API (Supabase › Project Settings › Data API › Exposed schemas).
5. Déployer la fonction `presence-auth` (verify_jwt désactivé) avec le secret `PRESENCE_PIN_SECRET` (64 caractères aléatoires).
6. Créer le premier administrateur : ligne dans `presence.gestionnaires` (role `admin`), avec un compte e-mail existant.
7. `npm run build`, puis publier le dossier `dist/` (GitHub Pages).
