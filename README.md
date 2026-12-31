<div align="center">

# ⛽ Suivi Carburant

**Demandes de carburant, contrôle automatique des anomalies et pilotage des dépenses d'une flotte de véhicules.**

*Ce dépôt contient l'application web (Angular). L'API (Laravel) est maintenue dans le dépôt `Suivi-Carburant-backend`.*

Un technicien saisit sa demande depuis le terrain, l'application la contrôle seule (kilométrage, consommation, plafond, justificatifs),
un responsable la valide ou la rejette, et la direction suit la dépense validée en temps réel.

![Angular](https://img.shields.io/badge/Angular-21-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Tests](https://img.shields.io/badge/tests-Vitest-2EA44F)
![PWA](https://img.shields.io/badge/PWA-hors%20ligne-5A0FC8)

</div>

---

## Sommaire

- [Pourquoi](#pourquoi)
- [Fonctionnalités](#fonctionnalités)
- [Captures](#captures)
- [Architecture](#architecture)
- [Démarrage rapide](#démarrage-rapide)
- [Tests](#tests)
- [Règles métier](#règles-métier)
- [Structure du dépôt](#structure-du-dépôt)

---

## Pourquoi

Dans une flotte, le carburant se gère souvent avec un tableur partagé, des photos envoyées par messagerie et des validations au téléphone.
Résultat : des relevés de compteur qui reculent sans que personne ne le voie, des montants hors plafond, des factures manquantes et une dépense
qu'on ne connaît qu'en fin de mois.

**Suivi Carburant** remplace ce circuit par un parcours unique, tracé de bout en bout, utilisable sur téléphone, même avec une connexion faible.

## Fonctionnalités

### Accueil et notifications
- **Accueil** : écran d'arrivée de chacun, « ce que j'ai à faire » (pièces à accepter, demandes à valider, files partagées triées par retard) selon ses permissions.
- **Notifications** : « À faire » (les tâches de l'Accueil) séparées de « À savoir » (informations), regroupées par acte et par jour.

### Saisie terrain
- Formulaire mobile en 3 étapes (véhicule et mission → relevés et montant → justificatifs), brouillon sauvegardé automatiquement.
- **Pré-remplissage intelligent** : à partir du matricule, l'historique propose le chauffeur, le site, le projet et le motif habituels.
- Photos du compteur et de la facture compressées sur l'appareil ; litres **calculés par le serveur** (montant ÷ prix du litre du carburant), prix figé à la création.
- **Contrôle automatique en direct** : l'agent voit les anomalies avant d'envoyer.
- **Modification** par l'auteur tant que la demande est en attente, par un administrateur à tout moment — chaque changement est tracé (qui, quand, avant → après).

### Détection d'anomalies
| Anomalie | Ce qui est vérifié |
|---|---|
| Kilométrage en régression | Le compteur est inférieur au dernier relevé du véhicule |
| Consommation anormale | Litres / km au-dessus de la moyenne glissante du véhicule (ou d'un seuil absolu) |
| Montant supérieur au plafond | Plafond global réglable |
| Deux fois le même jour au même endroit | Même véhicule, même jour, même site |
| Facture / photo du compteur manquante | Justificatifs obligatoires ou facultatifs selon le paramétrage |

Les anomalies sont **recalculées** à chaque écriture (création, modification, rejet, suppression), y compris pour les relevés suivants du même véhicule.

### Validation
- File d'attente avec trois dispositions (liste, tableau, analyse), raccourcis clavier, validation groupée des demandes conformes.
- Motif obligatoire pour valider malgré une anomalie grave, motif de rejet choisi dans une liste.
- Fenêtre « Annuler » de quelques secondes après chaque décision.

### Pilotage
- **Finances** : dépense validée, litres, coût au kilomètre, montant en attente, répartition par projet, site, véhicule, chauffeur.
- **Statistiques et Analyse** : graphiques configurables (séries, filtres, période), rapports par défaut, rapports enregistrés, épinglage au tableau de bord, export CSV / Excel / PDF.
- **Export ravitaillement** : canevas FUEL et Team, ou export personnalisé avec **colonnes calculées par formule** (traduites en vraies formules Excel).
- **Tableau de bord carburant** personnalisable par utilisateur.

### Achats et matériel
- Demandes de matériel : estimation, décision, commande, réceptions (partielles comprises), bon de commande et facture.
- Catalogue d’articles, catégories et fournisseurs ; tableau de bord des achats.
- **Matériel suivi pièce par pièce** (code, état, garantie, réparations) et stocks de consommables : remise, transfert avec acceptation, retour, utilisation déclarée.
- « Mon matériel » (une seule page : pièces à accepter, en attente de réponse, détenues), inventaire et vues par projet ou par article.
- **Équipes** : un chef d'équipe et des membres ; « Matériel par équipe » montre tout le matériel des membres, avec récupération et réaffectation par proposition acceptée.
- Un gestionnaire du matériel peut remettre ou transférer à la place des détenteurs (sans accord préalable, les personnes concernées sont prévenues).

### Messagerie
- Discussions directes, d'équipe, ou à propos d'une demande, d'une pièce ou d'un véhicule (lisibles par qui peut ouvrir l'élément), avec pièces jointes.
- Jamais de prix, de numéro de série, de note du personnel, d'e-mail ni de téléphone dans un fil.

### Administration
- Véhicules et chauffeurs (actifs / inactifs), import Excel par lots avec aperçu et reprise.
- Données de référence (régions, sites, projets, motifs, marques, modèles, types de documents).
- Rôles et permissions configurables, équipes (trois vues, glisser-déposer), journal d'activité, utilisateurs connectés en temps réel.
- **Mon profil** : nom modifiable, mot de passe, « Mes accès » déduits des permissions du compte.
- **Centre d'aide** intégré (34 articles par tâche ou par écran, aide sur l'écran en cours, « Poser une question »), visite guidée, thème clair / sombre.

## Captures

> Toutes les captures utilisent des données de démonstration fictives.

<table>
  <tr>
    <td width="50%"><img src="docs/captures/tableau-de-bord.jpg" alt="Tableau de bord : tâches à faire, dépenses du mois, graphique de la dépense validée"><br><sub><b>Tableau de bord</b> — ce qui attend une action, dépense du mois, tendances.</sub></td>
    <td width="50%"><img src="docs/captures/saisie.jpg" alt="Formulaire de saisie pré-rempli avec le contrôle automatique des anomalies à droite"><br><sub><b>Saisie</b> — pré-remplissage d'après l'historique du véhicule et contrôle automatique en direct.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/captures/validation.jpg" alt="File de validation : demandes à vérifier avec la raison de chaque alerte"><br><sub><b>Validation</b> — les demandes à vérifier d'abord, avec le chiffre qui pose problème.</sub></td>
    <td><img src="docs/captures/validation-dossier.jpg" alt="Validation en disposition dossier : file à gauche, dossier complet à droite"><br><sub><b>Validation, disposition « Dossier »</b> — file à gauche, dossier complet à droite, raccourcis V / R.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/captures/finances.jpg" alt="Page Finances : dépense validée, litres, coût au kilomètre, dépenses par mois et répartition par projet"><br><sub><b>Finances</b> — dépense validée, montant en attente, répartition par projet, site, véhicule…</sub></td>
    <td><img src="docs/captures/statistiques.jpg" alt="Statistiques : histogramme de la dépense validée par site"><br><sub><b>Statistiques et Analyse</b> — rapports configurables, exportables en CSV, Excel et PDF.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/captures/historique.jpg" alt="Historique des demandes regroupées par jour avec statuts et anomalies"><br><sub><b>Historique</b> — vues enregistrées, filtres, totaux par jour, export.</sub></td>
    <td><img src="docs/captures/export-ravitaillement.jpg" alt="Export ravitaillement : aperçu du canevas FUEL avec colonnes calculées"><br><sub><b>Export ravitaillement</b> — canevas FUEL / Team ou export personnalisé avec colonnes calculées.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/captures/detail-demande.jpg" alt="Détail d'une demande avec badge Modifiée et historique des modifications"><br><sub><b>Détail d'une demande</b> — chiffres, justificatifs, et historique des modifications (avant → après).</sub></td>
    <td><img src="docs/captures/connexion.jpg" alt="Écran de connexion"><br><sub><b>Connexion</b> — par identifiant, e-mail ou téléphone.</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/captures/saisie-mobile.jpg" alt="Saisie sur téléphone : formulaire en trois étapes" width="300"><br>
  <sub><b>Sur téléphone</b> — la saisie se fait en trois étapes, utilisable sur le terrain.</sub>
</p>

## Architecture

```
┌──────────────────────────┐        HTTPS, cookie de session        ┌───────────────────────────┐
│  Ce dépôt — Angular 21   │  ───────────────────────────────────▶  │  API Laravel (privée)     │
│  SPA + PWA (hors ligne)  │      Sanctum (SPA) + jeton XSRF        │  API REST  /api/*         │
│  signals, vitest         │  ◀───────────────────────────────────  │  MySQL 8, fichiers privés │
└──────────────────────────┘                                        └───────────────────────────┘
```

| Couche | Technologies |
|---|---|
| Frontend | Angular 21 (composants autonomes, signals, sans zone.js), design system maison, Chart.js, html2canvas, Service Worker |
| API (dépôt privé) | Laravel 12, Sanctum, MySQL 8 |
| Hébergement | Mutualisé (LWS) : **aucun worker de file ni cron requis** — imports et gros exports sont traités par lots pilotés par l'écran |

## Démarrage rapide

### Prérequis
- Node.js **20+** et npm
- **Font Awesome Pro 5.12.1** : la licence de Font Awesome Pro interdit sa redistribution, elle n'est donc pas dans ce dépôt.
  Copiez votre propre exemplaire sous licence dans `public/vendor/fontawesome/` (dossiers `css`, `webfonts`, `js`…).
- L'API Suivi Carburant (dépôt privé) qui tourne sur `http://localhost:8000`.

### Installation

```bash
npm install
npm start
```

L'application est disponible sur **http://localhost:4200** et appelle l'API définie dans `src/environments/` :

| Fichier | Utilisé par | URL de l'API |
|---|---|---|
| `environment.ts` | `npm start`, builds de développement | `http://localhost:8000/api` |
| `environment.prod.ts` | `npx ng build` (production) | URL de l'API de production |

L'authentification passe par un cookie de session (Laravel Sanctum) : le domaine du frontend doit figurer dans les domaines « stateful » de l'API.

### Build de production

```bash
npx ng build
```

Le résultat est dans `dist/gestion-activites-frontend/browser/` : un site statique (PWA avec service worker) à servir derrière un serveur web
qui renvoie toutes les routes vers `index.html`.

## Tests

```bash
npx tsc -b tsconfig.app.json --noEmit   # vérification des types
npx ng test --watch=false               # tests unitaires (Vitest)
npx ng build --configuration development
npx ng build                            # production (signale ce que le build de développement ne voit pas)
```

## Règles métier

Quelques décisions structurantes, appliquées partout dans le code :

- **Une demande rejetée n'est ni une dépense ni un relevé de référence** : elle est exclue des montants, des litres et du calcul des anomalies des demandes suivantes.
- **Dépense = demandes validées.** Les demandes en attente sont un montant « à venir », affiché à part. La page Finances et les Statistiques donnent le même chiffre pour la même période.
- **Les litres ne sont jamais saisis** : ils sont calculés par le serveur, au prix du litre figé à la création de la demande.
- **Le carburant d'un véhicule reconnu fait foi** : le serveur ignore toute valeur envoyée par le client pour un véhicule connu.
- **Tout changement est tracé** : décisions, modifications de demandes (avant → après), actions d'administration — dans le journal d'activité.

## Structure du dépôt

```
.
├── public/
│   ├── help/             Centre d'aide (Markdown, un article par tâche ou par écran)
│   └── vendor/           Font Awesome Pro — à fournir, non versionné
└── src/
    ├── app/
    │   ├── core/          Services, intercepteurs HTTP, modèles, gardes de routes
    │   ├── design-system/ Composants d'interface réutilisables
    │   ├── features/      Écrans (saisie, validation, finances, statistiques, administration…)
    │   └── shared/        Composants partagés
    ├── environments/      URL de l'API par environnement
    └── styles/            Jetons de design, thèmes clair et sombre
```

---

<div align="center">
Développé pour <strong>ALKAN SÉNÉGAL</strong> · Dakar
</div>
