## À quoi sert cet écran

Ce tableau de bord liste toutes les demandes de ravitaillement présentant au moins une anomalie détectée automatiquement, quel que soit leur statut (en attente, validée ou rejetée), avec un filtre par type d'anomalie.

## Les 6 types d'anomalie

- **Kilométrage en régression** — le kilométrage saisi est inférieur au dernier relevé connu pour ce véhicule.
- **Facture manquante** — aucune photo de la facture précédente n'a été jointe.
- **Photo du compteur manquante** — aucune photo du compteur kilométrique n'a été jointe.
- **Montant supérieur au plafond** — le montant demandé dépasse le plafond global.
- **Consommation anormale** — la consommation calculée s'écarte trop de la moyenne habituelle du véhicule (ou du seuil de repli s'il n'a pas encore assez d'historique).
- **Utilisé deux fois le même jour au même endroit** — deux demandes (ou plus) du même véhicule à la même date, sur le même site (gravité moyenne) : double saisie ou deux pleins dans la journée à vérifier. Deux sites différents le même jour ne déclenchent pas d'anomalie. La carte d'anomalie de la demande donne le constat (« ce véhicule a déjà été ravitaillé le même jour… », avec l'écart de temps) et rappelle l'autre plein : heure, chauffeur, kilométrage, montant.

Le détail exact des seuils utilisés (plafond, multiplicateur de consommation…) est expliqué dans le chapitre « Paramètres ».

## Actions principales

- Lire d'un coup d'œil la taille de la file : la pastille à côté du titre indique combien de demandes attendent une décision, et les onglets En attente / Traitées / Toutes affichent leur effectif.
- Filtrer avec les deux menus en haut de l'écran : « Type » (le nombre entre parenthèses indique combien de demandes sont concernées) et « Région » ; les compteurs des onglets suivent ces filtres, et « Type : tous » / « Région : toutes » les remettent à zéro.
- Les demandes sont regroupées par bandeaux de gravité (haute, puis moyenne). Sous le nom de l'anomalie, une ligne grise donne les chiffres réels (par exemple le montant et le plafond, ou le kilométrage saisi et le dernier relevé) ; « · +2 » signale que la demande porte deux autres anomalies.
- Cliquer sur la matricule ou sur le nom du chauffeur (soulignés en pointillé) pour ouvrir son aperçu sur le côté.
- Utiliser le bouton « Examiner » (demande en attente) ou « Voir » (demande déjà traitée) pour ouvrir le détail complet de la demande ; la ligne elle-même n'est pas cliquable.

## Pièges courants

- Les anomalies se calculent sans tenir compte des demandes rejetées (elles ne servent ni de dernier relevé, ni de plein de référence pour « utilisé deux fois le même jour »).
- Une demande peut apparaître ici même si elle a déjà été validée ou rejetée — contrairement à l'écran Validation, celui-ci liste par anomalie et pas par statut à traiter.
- Un seul filtre de type est actif à la fois ; il n'est pas possible de cumuler plusieurs types d'anomalie dans le filtre.
