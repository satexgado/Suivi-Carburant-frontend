## À quoi sert cet écran

Le module Statistiques et Analyse permet de construire des graphiques et des tableaux à partir des données de demandes de ravitaillement, de véhicules et d'anomalies — pour suivre une tendance, comparer des catégories, ou surveiller les coûts et la consommation.

## Actions principales

- Choisir un rapport déjà préparé dans « Rapports par défaut » (répartition par statut, par projet ou par région, évolution mensuelle des demandes, montant et litres consommés, montant par type de carburant, litres par chauffeur, anomalies par type, parc de véhicules par marque, par type ou par carburant…), ou consulter un rapport enregistré dans « Mes rapports ». Les rapports qui comparent « l'année en cours à l'année précédente » suivent automatiquement l'année en cours.
- Construire son propre graphique : choisir une métrique (ex. nombre de demandes, montant total), une dimension pour regrouper les résultats (ex. par statut, par mois, par région, par chauffeur ou par type de carburant, Essence / Gasoil), puis cliquer sur « Valider ». Le type de carburant est aussi disponible comme filtre et comme colonne des tableaux.
- Ajouter plusieurs séries à un même graphique, chacune avec ses propres filtres et sa propre couleur (utile pour comparer l'année en cours à l'année précédente). Les filtres proposés dépendent de la métrique : par exemple, le statut ou la région n'existent pas pour « Nombre de véhicules ». Si vous changez de métrique, les filtres qui ne s'appliquent plus sont retirés et un message vous le signale.
- Afficher aussi les résultats sous forme de tableau, avec les colonnes de votre choix.
- Exporter le graphique ou le tableau en CSV, Excel ou PDF.
- Enregistrer un rapport personnalisé pour le retrouver plus tard dans « Mes rapports ».

## Pièges courants

- Le bouton « Valider » reste désactivé jusqu'à ce qu'une métrique et une dimension aient été choisies — ce n'est pas un bug, juste une étape manquante.
- Les rapports comparant l'année en cours à l'année précédente affichent deux séries de couleurs différentes sur le même graphique — une série à zéro en tout début d'année n'est pas une erreur, l'historique se remplit progressivement.
- Les montants et les litres (« Montant total », « Litres totaux ») ne comptent **pas** les demandes rejetées : une demande rejetée n'est pas une dépense. Le nombre de demandes, lui, les compte toutes (avec leur statut).
- Le « Délai moyen de validation » est exprimé en jours (entre la saisie de la demande et sa décision) et ne porte que sur les demandes déjà validées ou rejetées ; il n'est visible que pour les comptes qui peuvent valider.
- Changer l'affichage d'un graphique (barres, ligne, nuage de points) dans l'en-tête ne relance aucune requête et ne modifie pas le rapport enregistré — c'est un aperçu local, à distinguer du type de graphique choisi dans le panneau Paramètres.
