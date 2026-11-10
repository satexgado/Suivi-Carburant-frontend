## À quoi sert cet écran

La page Finances montre les dépenses carburant : combien a été dépensé, en quoi (litres, coût au kilomètre), où (projet, site, véhicule, chauffeur, motif) et ce qui reste à décider. Elle est réservée aux comptes qui détiennent la permission « Finances — lecture » (aujourd'hui l'administrateur ; elle peut être accordée à un autre rôle depuis « Rôles & permissions »).

## Ce qui compte comme dépense

- La **dépense** est le montant des demandes **validées**.
- Les demandes **en attente** sont montrées à part (tuile « En attente » et barres claires du graphique) : c'est de l'argent à venir, pas encore une dépense.
- Les demandes **rejetées** n'apparaissent nulle part dans cette page : une demande rejetée n'est pas une dépense.
- La page **Statistiques et Analyse** utilise la même définition : sa « Dépense validée » et ses « Litres validés » donnent, sur une même période, les mêmes chiffres que cette page.

## Actions principales

- Choisir une **période** (toutes les dates par défaut) : toutes les dates, aujourd'hui, 7 ou 30 derniers jours, ce mois, mois dernier, un mois ou une année précis, ou deux dates (« Du / Au »). La variation de la « Dépense validée » compare la période à la précédente de même durée.
- **Rechercher** comme dans l'Historique : la recherche couvre matricule, chauffeur, motif, site, région et projet, ignore les espaces et les tirets d'une plaque (« ab992 » trouve « AB 992 KH ») et, si rien ne correspond, propose le résultat le plus proche (« Vouliez-vous dire … ? »). La touche Entrée l'applique tout de suite. Vous pouvez aussi **filtrer** par région, site, projet, motif, carburant ou statut (validée / en attente). Les filtres actifs s'affichent en puces ; « Tout effacer » les retire d'un coup.
- Lire les cinq chiffres du haut : dépense validée, litres (et prix moyen), coût au kilomètre, nombre de demandes (dont celles au-dessus du plafond) et montant en attente.
- Dans « Dépenses par mois », cliquer sur un mois pour n'afficher que lui. Les mois couverts par la période sont en couleur, les autres sont grisés.
- Dans « Répartition », choisir la dimension (projet, site, véhicule, chauffeur, motif), cliquer sur une ligne pour filtrer toute la page dessus (un second clic retire le filtre) et ouvrir « Voir tout » pour la liste complète.
- Parcourir le tableau « Demandes » : il se prolonge de lui-même quand vous descendez, jusqu'à « Fin de la liste ». Trier par date ou par montant. Les montants au-dessus du plafond (Paramètres) sont en rouge.
- **Exporter** les lignes correspondant aux filtres en CSV (s'ouvre directement dans Excel).

## Pièges courants

- Le **coût au kilomètre** est la dépense validée divisée par les kilomètres réellement parcourus entre deux relevés (le dernier relevé retenu du véhicule, même antérieur à la période). Il affiche « — » quand aucun trajet n'est calculable (premier relevé d'un véhicule, ou kilométrage qui recule).
- Le pied du tableau totalise les demandes validées **et** en attente de la période ; il peut donc dépasser la tuile « Dépense validée ».
- Un filtre « Statut : En attente » donne une dépense validée à 0 : c'est normal, elle ne compte que les validées.
- L'export est limité à 100 000 lignes ; au-delà, un message demande de réduire la période ou les filtres.
