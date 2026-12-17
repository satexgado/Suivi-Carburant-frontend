## À quoi sert cet écran

Ce chapitre liste les 11 permissions du catalogue RBAC (visible sur l'écran **Rôles & permissions**, dans le formulaire de création/modification d'un rôle) et explique concrètement ce que chacune autorise. Les rôles sont des données, pas une liste figée : un administrateur peut créer un rôle personnalisé en combinant librement ces 11 permissions — ce catalogue est donc la référence unique pour composer un rôle sur mesure, plutôt que de deviner ce qu'un rôle existant (« Responsable », « Technicien / Chauffeur ») autorise réellement.

## Ravitaillement

- **Demandes de ravitaillement — lecture** (`ravitaillement:read`) — voir les demandes de carburant (Historique, détail d'une demande) sans pouvoir en soumettre ni en valider.
- **Demandes de ravitaillement — saisie** (`ravitaillement:write`) — soumettre une nouvelle demande de carburant depuis l'écran Saisie.
- **Demandes de ravitaillement — validation** (`ravitaillement:validate`) — valider ou rejeter les demandes en attente depuis l'écran Validation.
- **Anomalies — lecture** (`anomalies:read`) — voir l'écran Anomalies listant les demandes ayant déclenché une détection automatique.

## Véhicules et chauffeurs

- **Véhicules — lecture** (`vehicles:read`) — voir la liste et la fiche détaillée des véhicules du parc.
- **Véhicules — écriture** (`vehicles:write`) — créer, modifier, activer/désactiver et supprimer des véhicules. C'est aussi, avec la gestion des chauffeurs, ce qui donne accès à l'écran « Demandes à régulariser » (rattacher les demandes à une fiche véhicule) et au widget de tableau de bord correspondant.
- **Chauffeurs — lecture** (`chauffeurs:read`) — voir la liste et la fiche détaillée des chauffeurs.
- **Chauffeurs — gestion** (`chauffeurs:manage`) — créer, modifier, activer/désactiver et supprimer des chauffeurs. Ouvre aussi l'écran « Demandes à régulariser » (rattacher les demandes à une fiche chauffeur).

## Administration

- **Types de documents — gestion** (`document-types:manage`) — créer et modifier les types de pièces jointes proposées sur le formulaire de Saisie.
- **Régions, sites et motifs — gestion** (`reference-data:manage`) — gérer les régions, sites, motifs, projets, types de véhicule et marques/modèles utilisés dans les formulaires. C'est aussi cette permission qui donne accès au widget « Fichiers orphelins » (elle recouvre la suppression définitive d'un fichier).
- **Paramètres — gestion** (`settings:manage`) — modifier les réglages globaux : plafond de montant, seuils de détection d'anomalie et prix du litre par type de carburant.

## Achats et matériel

Huit permissions pilotent le module (aucun rôle n'en reçoit par défaut : l'administrateur compose les rôles).

- **Matériel — demander** (`materiel:demander`) — soumettre une demande de matériel et suivre les siennes.
- **Matériel — estimer les prix** (`materiel:estimer`) — saisir les prix estimés des demandes dont le besoin est validé.
- **Matériel — valider** (`materiel:valider`) — valider ou rejeter le besoin, puis le prix estimé.
- **Matériel — approvisionner** (`materiel:approvisionner`) — saisir les prix réels, enregistrer commande, réception et remise, clôturer.
- **Matériel — consulter** (`materiel:consulter`) — tout voir en lecture seule (rôle du comptable).
- **Matériel — voir les montants** (`materiel:prix`) — sans elle, tous les prix et montants du module sont masqués.
- **Matériel — signaler l'état** (`materiel:etat`) — signaler l'état d'une pièce (bon, moyen, mauvais avec photos).
- **Matériel — catalogue d'articles** (`materiel:catalogue`) — gérer les articles et leurs catégories (Administration).

## Ce qu'aucune de ces 11 permissions ne couvre

Deux capacités restent réservées au rôle **Accès complet** (`is_full_access`), et n'apparaissent pas dans ce catalogue de 11 permissions cochables : la gestion des utilisateurs et des rôles eux-mêmes (créer un compte, changer un mot de passe, composer un rôle), et la consultation du Journal d'activité. Un rôle personnalisé, aussi large soit-il en cochant les 11 permissions ci-dessus, ne donne jamais accès au module d'administration des comptes — seul « Accès complet » l'ouvre. C'est une distinction volontaire : elle garantit qu'un rôle personnalisé ne peut jamais s'octroyer, ni octroyer à d'autres, des droits d'administration des comptes par accumulation de permissions.

## Pièges courants

- Une permission ne donne accès qu'à ce qu'elle décrit précisément — par exemple, `chauffeurs:read` seul (sans `chauffeurs:manage`) permet de consulter la liste des chauffeurs mais pas de désactiver un chauffeur ni de renommer un chauffeur depuis sa fiche.
- Les libellés affichés dans le formulaire de rôle (ex. « Véhicules — écriture ») sont volontairement courts ; l'infobulle « ? » à côté de chaque case affiche la phrase complète ci-dessus.
- Un rôle marqué **Accès complet** obtient automatiquement les 11 permissions ci-dessus (et toute permission future ajoutée au catalogue) — cocher individuellement des permissions sur un tel rôle n'a aucun effet, la case correspondante n'est d'ailleurs pas proposée.
