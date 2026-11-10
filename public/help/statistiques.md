## À quoi sert cet écran

Le module Statistiques et Analyse permet de construire des graphiques à partir des demandes de ravitaillement, des véhicules et des anomalies — pour suivre une tendance, comparer des catégories, ou surveiller les coûts et la consommation. Il peut aussi afficher, sous le graphique, le tableau des lignes qui le composent.

Pour une vue d'ensemble de la dépense avec une période, des filtres et le détail ligne par ligne, la page **Finances** est faite pour cela ; Statistiques sert à croiser les données à sa façon.

## Ce que comptent les chiffres

- **Dépense validée** et **Litres validés** : uniquement les demandes **validées** — exactement comme la page Finances. Sur une même période, les deux pages donnent le même montant.
- **Montant en attente** : les demandes qui attendent encore une décision. C'est de l'argent à venir, pas encore une dépense ; il est volontairement à part.
- **Nombre de demandes** : toutes les demandes, quel que soit leur statut (rejetées comprises).
- **Délai moyen de traitement** : en jours, entre la saisie de la demande et sa décision, qu'elle soit validée ou rejetée ; il n'est visible que pour les comptes qui peuvent valider.
- **Nombre d'anomalies** : les anomalies de toutes les demandes, y compris celles de demandes rejetées, datées par la date de leur demande.
- **Nombre de véhicules** : tous les véhicules, actifs ou non, datés par leur date d'ajout.

Une demande **rejetée** n'est jamais une dépense. Pour les métriques de dépense et de litres, le statut est déjà fixé : le regroupement et le filtre « Statut » ne sont donc pas proposés.

## Actions principales

- **Choisir un rapport** : le bouton ouvre la liste des « Rapports par défaut » (répartition par statut, par projet ou par région, évolution mensuelle, dépense validée par mois ou par site, montant en attente, litres validés, litres par chauffeur, anomalies par type, parc de véhicules…) et de « Mes rapports ». Cliquer sur un rapport l'affiche tout de suite. Les rapports qui comparent « l'année en cours à l'année précédente » suivent automatiquement l'année en cours. L'icône en forme de courbe épingle le rapport au **tableau de bord** ; le crayon le personnalise.
- **Paramètres du graphique** : choisir une métrique, une dimension pour regrouper les résultats (par statut, par mois — les mois s'affichent en toutes lettres —, par région, par chauffeur, par type de carburant…), le type de graphique, puis « Valider ». Les dimensions et les filtres proposés dépendent de la métrique ; si vous changez de métrique, les filtres qui ne s'appliquent plus sont retirés et un message vous le signale.
- **Plusieurs séries** dans un même graphique, chacune avec ses filtres et sa couleur (par exemple deux années côte à côte). Les totaux de la bande de résumé sont alors donnés série par série.
- **Filtre « Période »** : toutes les dates, un mois ou une année précis, ou deux dates (« Du / Au », l'une des deux peut rester vide). Une période est enregistrée avec ses dates : un rapport sauvegardé ne suit pas « les 30 derniers jours ». Pour les anomalies la période est celle de la demande concernée ; pour les véhicules, celle de leur ajout.
- **Afficher aussi en tableau** : sous le graphique, le tableau liste exactement les lignes que le graphique additionne (même métrique, mêmes filtres — pour une dépense, les demandes validées seulement), avec les colonnes de votre choix. Avec plusieurs séries, le tableau suit la première, et le dit. Il n'existe pas de tableau pour les anomalies.
- **Exporter** le graphique ou le tableau en CSV, Excel ou PDF. Les fichiers portent les mêmes libellés et la même unité que l'écran. Un tableau très long est préparé en arrière-plan : une barre de progression s'affiche, puis le fichier se télécharge. Le graphique peut aussi être téléchargé en image (PNG) ou imprimé.
- **Enregistrer ce rapport** : donner un nom dans la fenêtre qui s'ouvre ; le rapport retrouve ses séries, ses filtres et, si le tableau était affiché, ses colonnes.

## Pièges courants

- Le bouton « Valider » reste désactivé jusqu'à ce qu'une métrique et une dimension aient été choisies — ce n'est pas un bug, juste une étape manquante.
- Les rapports comparant l'année en cours à l'année précédente affichent deux séries sur le même graphique — une série à zéro en tout début d'année n'est pas une erreur, l'historique se remplit progressivement.
- Un résultat vide pour la dépense veut souvent dire qu'aucune demande **validée** ne correspond : les demandes en attente sont dans « Montant en attente ».
- Un rapport ancien qui contient un filtre disparu s'ouvre quand même, avec un avertissement : ses chiffres ne sont pas filtrés par ce filtre.
- Changer l'affichage d'un graphique (barres, ligne, nuage de points) dans l'en-tête ne relance aucune requête et ne modifie pas le rapport enregistré — c'est un aperçu local, à distinguer du type de graphique choisi dans le panneau « Paramètres du graphique ».
- Un rapport épinglé au tableau de bord se recharge à chaque visite ; s'il n'est plus accessible (supprimé, ou permission retirée), le tableau de bord le dit et propose de le retirer.
- La page est ouverte à qui peut consulter les ravitaillements ; chaque métrique reste soumise à sa propre permission (délai : validation, anomalies : consultation des anomalies, véhicules : consultation des véhicules).
