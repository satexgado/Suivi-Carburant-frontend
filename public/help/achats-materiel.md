## À quoi sert ce module

« Achats et matériel » suit une demande de matériel de bout en bout : le besoin d'un chef de projet, les deux décisions de la direction, l'estimation et l'achat, puis la livraison article par article jusqu'à la clôture. Tout est daté et attribué : chaque étape est inscrite dans l'**historique** de la demande.

## Le cycle d'une demande

1. **Demande** — un chef de projet décrit son besoin (projet, site, date souhaitée, urgence, justification, articles, photos, pièces jointes). Il ne saisit **aucun prix**.
2. **Besoin à valider** — le directeur général valide ou rejette le besoin (commentaire obligatoire pour rejeter).
3. **Prix à estimer** — le responsable achat saisit un prix par article (et, s'il le souhaite, un fournisseur pressenti), rattache un article libre au catalogue, puis envoie au directeur général. Il peut aussi **demander une précision** au demandeur : c'est une mention et une notification, pas un nouveau statut.
4. **Prix à valider** — le directeur général valide le coût, le rejette, ou **renvoie la demande à l'achat** (commentaire obligatoire) pour une nouvelle estimation.
5. **Validée**, puis **en cours d'approvisionnement** — l'achat saisit les **prix réels** (la commande) et enregistre la **livraison de chaque article** : « livré » (date) ou « non livré » (motif, avec « livraison attendue » si elle est encore espérée).
6. **Clôturée** — possible quand chaque article est livré (avec son prix réel) ou déclaré non livré avec un motif.

Les lignes (articles et quantités) sont **figées** dès la première validation : pour changer le besoin, on rejette et on refait une demande.

## Les écrans

- **Demandes** — la liste, avec un onglet par statut, la recherche, la période et le projet. Un demandeur sans autre droit ne voit que **ses** demandes. La case « Mes demandes » apparaît pour qui voit tout.
- **Nouvelle demande** — le formulaire de création. Un article du catalogue remplit son nom, son unité et son mode de suivi ; un article libre est surligné « Nouvel article — l'achat le rattachera au catalogue ».
- **Traitement** — la file de ce qui attend **votre** action, la plus ancienne d'abord : « À estimer », « À valider », « À approvisionner », « À livrer » (seuls les onglets que vos droits ouvrent apparaissent). Le badge du menu compte ce qui vous attend. Après une décision, la demande suivante s'ouvre toute seule.
- **Dossier** — le détail d'une demande : étapes, articles, besoin, pièces jointes, panneau d'action selon l'étape, historique.
- **Mon matériel**, **Inventaire** — voir la section « Après la livraison ».
- **Catégories d'articles** (Administration) — les familles qui rangent le catalogue ; une catégorie qui contient des articles ne peut pas être supprimée.
- **Catalogue d'articles** (Administration) — les articles proposés dans les demandes, leur catégorie, leur unité et leur mode de suivi (à l'unité ou en quantité). Un article n'est jamais supprimé : on le désactive.

## Après la livraison : le matériel

Chaque article **livré** est reçu automatiquement dans le **stock du projet** : une fiche par pièce pour le matériel suivi à l'unité (codes MAT-année-numéro, consécutifs), une quantité en stock pour les fournitures.

- **Remise** — le responsable achat remet une pièce ou une quantité à une personne (depuis l'Inventaire ou la fiche). La personne doit **accepter** ; tant qu'elle n'a pas répondu, le matériel reste dans le stock. Un refus demande un motif et prévient l'achat.
- **Mon matériel** — ce qui est à votre nom, ce qu'on vous propose (à accepter ou refuser) et ce que vous avez proposé (vous pouvez annuler tant qu'il n'y a pas de réponse). Le badge du menu compte les propositions qui vous attendent.
- **Transfert** — vous donnez à quelqu'un ce que vous détenez, avec un **motif** ; il doit accepter. Pour une fourniture, la quantité proposée est réservée tout de suite et rendue si c'est refusé. Une proposition sans réponse depuis **48 h** est signalée en rouge.
- **Remettre au stock** — immédiat ; l'achat est prévenu.
- **Signaler l'état** (permission « état ») — bon, moyen ou mauvais, avec une description et des photos pour moyen/mauvais. Un « mauvais état » prévient l'achat ; le détenteur peut alors cliquer sur **Demander un remplacement**, qui ouvre une demande déjà préremplie.
- **Sortir du parc** — l'achat retire une pièce perdue, volée ou irréparable, avec un motif. La fiche et l'historique restent.
- **Inventaire** — toutes les pièces (détenteur, état, statut), les fournitures en stock, les chiffres du parc, la valeur d'achat (avec la permission « montants ») et l'**export CSV** des filtres affichés.
- **Fiche d'une pièce** — son historique complet : réception, remises, transferts, états signalés, sortie.
- **Matériel par projet** — le parc en service de chaque projet. Une pièce compte dans le projet qui l'a achetée ; elle reste attribuée à la personne qui la détient. La valeur est celle du parc en service, pas celle des achats commandés sur une période.

## Gérer à la place des agents

La permission « Matériel — gérer à la place des détenteurs » (rôle **Gestionnaire de matériel**, et l'administrateur) permet d'agir sur le matériel de n'importe qui, quand les agents ne se servent pas de l'application.

- **Appliqué tout de suite** — une remise ou un transfert fait à la place d'un agent n'attend pas son accord : l'ancien et le nouveau détenteur sont prévenus, et l'historique dit qui a agi.
- **Depuis la fiche d'une pièce** — transférer, remettre au stock, signaler l'état, réparation, sortie, et répondre à une proposition en attente.
- **Depuis l'Inventaire › Consommables** — le bouton « Actions » d'une ligne : remettre ou transférer, remettre au stock, déclarer une utilisation ou une perte.
- **Depuis l'Inventaire › En attente** — toutes les propositions sans réponse, à accepter, refuser ou annuler.

## Ce que disent les écrans sans le dire

- **Tableau de bord achats** — « Achats commandés » = ce qui a été commandé pendant la période, au prix réel ; « Valeur du parc en service » = le prix d'achat du matériel utilisé aujourd'hui, quelle que soit sa date.
- **Projets × catégories** — pièces suivies à l'unité, comptées dans le projet qui les a achetées, stock du projet compris ; les consommables sont dans « Matériel par article ».
- **Mon matériel** — tant que vous n'avez pas répondu à une proposition, la pièce reste au nom de la personne qui la remet ; et vous restez responsable de ce que vous remettez tant que l'autre n'a pas accepté.
- **Matériel par équipe** — une équipe regroupe des personnes avec un chef d'équipe ; l'administration la crée. Sans équipe dirigée, l'écran est vide.
- **Dossier d'une demande** — les articles et quantités sont figés dès la validation du besoin (pour les changer : rejeter et refaire la demande). Le bouton « Clôturer » s'active quand chaque article est livré, ou déclaré non livré avec un motif, et que le numéro de commande est renseigné.
- **Ajouter du matériel existant** — une pièce ajoutée par erreur se retire depuis sa fiche tant qu'elle n'a eu aucun mouvement.
- **Catalogue, Catégories, Fournisseurs** — le catalogue liste les articles que l'on peut demander (catégorie, unité, mode de suivi) ; les catégories rangent le catalogue et une catégorie qui contient des articles ne peut pas être supprimée ; les fournisseurs sont ceux choisis à l'estimation et à la commande, avec ce qu'ils ont livré.

## Les montants

Les prix et totaux ne sont montrés qu'aux comptes qui détiennent « Matériel — voir les montants ». Sans elle, les colonnes et les montants sont absents, **y compris** de l'historique et des notifications, qui ne contiennent jamais de montant.

## Notifications

Chaque étape prévient la personne suivante : nouvelle demande (direction), besoin validé (achat et demandeur), prix à valider (direction), demande renvoyée à l'achat, validation ou rejet (demandeur), clôture. Cliquer sur une notification ouvre la demande.

## Pièges courants

- Une demande **rejetée** ne se rouvre pas : le demandeur en dépose une nouvelle.
- La clôture est refusée tant qu'un article est « en attente », qu'une livraison est encore « attendue », ou qu'un article livré n'a pas son prix réel.
- Deux personnes qui décident en même temps : la seconde reçoit « Cette demande a déjà été traitée à cette étape ».
