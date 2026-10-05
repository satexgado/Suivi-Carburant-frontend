## À quoi sert cet écran

Cet écran liste tous les véhicules suivis (voitures, utilitaires, motos…), avec leur immatriculation, leur marque/modèle, leur type de carburant et leur statut actif/désactivé. Il fonctionne exactement comme l'écran **Chauffeurs**.

## Actions principales

- Basculer entre la **vue cartes** et la **vue tableau** avec les deux boutons de la barre d'outils : votre choix est mémorisé. Le tableau ajoute, pour chaque véhicule, le dernier ravitaillement, la consommation moyenne (L/100 km, indicative) et le nombre d'anomalies des 30 derniers jours ; un clic sur l'en-tête d'une colonne trie (pour ces trois colonnes, le tri porte sur la page affichée).
- Rechercher un véhicule par immatriculation, marque ou modèle ; trier avec « Trier par… » (marque, modèle, matricule, date de mise en circulation) et le bouton d'ordre croissant/décroissant ; filtrer par type, type de carburant (Essence/Gasoil) et statut (actifs/inactifs) dans le menu des filtres.
- Créer un nouveau véhicule — les champs Marque, Modèle et Type proposent les valeurs déjà utilisées (les plus fréquentes en premier), ou permettent d'en saisir une nouvelle. Le **Type de carburant** (Essence/Gasoil) est obligatoire : c'est lui qui détermine automatiquement le prix du litre appliqué aux demandes de ravitaillement de ce véhicule (voir le chapitre « Paramètres »).
- Utiliser le menu « ⋯ » d'une carte ou d'une ligne : **Aperçu rapide**, puis (avec le droit de gestion des véhicules) **Désactiver / Réactiver**, **Dupliquer** (ouvre le formulaire pré-rempli), **Modifier** et **Supprimer** (annulable pendant quelques secondes ; impossible si le véhicule a des demandes).
- Ouvrir la **fiche détail** d'un véhicule (réservée à ceux qui peuvent lire le ravitaillement pour les chiffres) : une phrase de synthèse résume la consommation, le dernier plein et les anomalies du mois ; quatre tuiles donnent le dernier relevé (km, date, kilomètres depuis le plein précédent), la consommation en L/100 km sur 3 mois face au **seuil** (celui qui s'appliquerait au prochain plein : la moyenne récente × le multiplicateur des Paramètres, ou le plafond de repli tant que l'historique est court), la dépense du mois face au mois précédent et les anomalies (du mois, sur 3 mois, avec la plus fréquente). Le graphique montre la consommation des 6 derniers mois (barres ambrées au-dessus du seuil). Le tableau « Derniers pleins » surligne les pleins qui portent une anomalie ; un clic ouvre la demande. « Conduit par » liste les chauffeurs avec leur nombre de pleins et leur consommation. « Voir les N dans l'historique » ouvre l'Historique filtré sur la plaque. Le menu « ⋮ » regroupe Désactiver/Réactiver, Dupliquer, « Historique des modifications » (comptes à accès complet : ouvre le journal d'activité filtré sur ce véhicule) et Supprimer.
- Désactiver un véhicule retiré du parc : il n'apparaît plus dans les suggestions de l'écran Saisie, mais reste consultable et modifiable ici.
- **Exporter** (bouton réservé aux comptes à accès complet) : « les résultats affichés » respecte la recherche, les filtres et le tri en cours ; « tout » exporte le parc entier, sans filtre. Le fichier Excel a les mêmes colonnes que le modèle d'import.

## Pièges courants

- Le champ Modèle reste désactivé tant qu'aucune Marque n'est choisie : ses suggestions dépendent de la marque sélectionnée.
- Un matricule saisi sur Saisie qui ne correspond à aucun véhicule ici crée quand même la demande — elle apparaît ensuite comme « sans véhicule lié » dans Historique, avec la possibilité de la rattacher (page « À régulariser ») ou de créer la fiche manquante.
- La consommation moyenne est un repère : litres consommés ÷ distance parcourue sur tout l'historique du véhicule, pas le seuil utilisé pour détecter une anomalie.
- Hors connexion, la liste affichée est la dernière copie connue : les actions de modification sont désactivées jusqu'au retour du réseau.
