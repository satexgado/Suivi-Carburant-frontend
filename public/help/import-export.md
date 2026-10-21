## À quoi sert cet écran

Cet écran permet d'importer des véhicules en masse depuis un fichier Excel, d'exporter la liste des véhicules existants, et de générer les deux canevas Excel utilisés pour le suivi carburant (FUEL et Team).

## Actions principales

- Télécharger le modèle Excel vierge pour les véhicules — il contient déjà les bonnes colonnes dans le bon ordre.
- Déposer un fichier Excel rempli pour en analyser le contenu avant import : l'aperçu affiche, ligne par ligne, les données telles qu'elles seront importées (matricule, marque, modèle, type, carburant, puissance, date), avec leur statut (valide, avertissement, erreur) et le motif des erreurs. Les onglets Tout / Valides / Avertissements / Erreurs filtrent les lignes ; une phrase résume ce qui sera créé. Rien n'est écrit tant que vous ne confirmez pas.
- Corriger les lignes en erreur signalées par l'aperçu, puis confirmer l'import des lignes valides.
- Suivre l'import en direct (par lots de quelques secondes) : les mêmes lignes passent de « En attente » à « En cours » puis « Importée » (ou « Erreur » avec le motif), avec le compteur et la barre de progression. Une fois terminé, les onglets Tout / Importées / Erreurs permettent de relire le résultat.
- Consulter l'historique des imports déjà effectués et télécharger le rapport d'erreurs d'un import.
- Exporter tous les véhicules existants vers un fichier Excel.
- Exporter le canevas **FUEL** : reprend l'ensemble des demandes de ravitaillement avec les colonnes calculées Consommé/Moyenne/Normal KM/Restant, à partir de l'historique de chaque véhicule. Au-delà de 3 000 demandes, le fichier est fourni en CSV (qui s'ouvre dans Excel) plutôt qu'en .xlsx ; au-delà de 100 000, un message demande d'affiner depuis l'Historique, qui permet de filtrer par période.
- Exporter le canevas **Team** : grille chauffeur × jour pour un mois choisi — sélectionnez le mois avant de cliquer sur « Exporter (Team) ».

## Pièges courants

- Utilisez toujours le modèle téléchargé depuis cette page plutôt qu'un fichier fait maison : l'ordre et le nom des colonnes doivent correspondre exactement.
- Un import ne bloque pas l'intégralité du fichier à cause d'une seule ligne en erreur : seules les lignes valides sont importées, les lignes en erreur sont signalées à part pour être corrigées et réimportées séparément.
- Limites : fichier .xlsx de 10 Mo au plus, 5 000 lignes analysées au plus, et l'aperçu expire au bout de 30 minutes (il faut alors recommencer l'analyse). Les lignes en erreur sont ignorées ; les 200 premières erreurs seulement sont conservées dans le rapport.
- L'import avance par petits lots tant que la page reste ouverte : ne la fermez pas pendant l'import. En cas de coupure (connexion, serveur), l'écran affiche « Import interrompu » ; ce qui est déjà importé est conservé et le bouton « Reprendre » continue à la ligne suivante.
- L'export « Team » nécessite un mois sélectionné dans le champ dédié — sans mois choisi, le bouton n'a aucun effet.
- Cet écran n'est visible que par les comptes ayant un accès complet (administrateur).
