## À quoi sert cet écran

L'écran « Export ravitaillement » (menu Administration) produit les fichiers Excel de suivi carburant : le canevas **FUEL**, la grille **Team** et vos propres exports. Vous choisissez un modèle, filtrez les demandes, réglez les colonnes (cocher, réordonner, ajouter des colonnes calculées par formule), vérifiez l'aperçu, puis téléchargez. Il est réservé aux comptes ayant un accès complet (administrateur).

## Les trois modèles

- **FUEL** : le canevas du suivi carburant, avec ses formules d'origine. **KM Avant** est le dernier relevé du véhicule (le compteur de son plein précédent), **KM Après** le kilométrage actuel (le compteur saisi à ce plein). Consommé = KM Après − KM Avant ; Moyenne consommation = Consommé ÷ litres (km par litre) ; Normal KM = litres × la norme (Paramètres, 8 km/L par défaut) ; Restant = Normal KM − Consommé. Un Restant négatif signifie que le véhicule a roulé plus que ces litres ne le permettent à la norme.
- **Team** : la grille chauffeur × jours d'un mois, avec les totaux (TOTA et ligne TOTAL) en vraies formules SOMME. Les demandes sans chauffeur de la liste sont cumulées sur une ligne « NON ATTRIBUÉ » : le TOTAL du mois est la dépense réelle, comme sur la page Finances. Les colonnes de cette grille sont fixes ; pour vos propres colonnes, utilisez « Personnalisé ».
- **Personnalisé** : une ligne par demande, avec les colonnes que vous choisissez et celles que vous calculez.

## Actions principales

- **Période** (toutes les dates par défaut), puis le bouton **Données** : statut (par défaut toutes les demandes sauf les rejetées), site, projet, carburant, et un nombre de lignes à limiter (les plus récentes, les plus anciennes, les montants ou les volumes les plus élevés).
- Le bouton **Colonnes** : cocher les colonnes, les monter ou les descendre et **ajouter une colonne calculée** : donnez-lui un nom et une formule, par exemple `[Montant] / [Consommé]` ou `ARRONDI([QT Litre] / [Consommé] * 100; 1)`. Les puces insèrent les colonnes et fonctions (ARRONDI, SI, MIN, MAX, ABS) ; le test sur la première ligne donne le résultat tout de suite, ou la phrase qui dit quoi corriger.
- L'**aperçu** montre les 8 premières lignes ; le pied « Total » porte sur toutes les lignes du fichier. Les colonnes calculées sont teintées.
- **Télécharger** : Excel (.xlsx), ou CSV au-delà de 3 000 lignes (le fichier est alors fourni en CSV, qui s'ouvre dans Excel, sans les formules). Au-delà de 100 000 lignes, il faut affiner les filtres.

## Pièges courants

- **Une colonne citée vide donne un résultat vide** : si KM Avant est vide (premier plein d'un véhicule), Consommé est vide, et les colonnes qui en dépendent aussi. Une division par zéro donne aussi une cellule vide, jamais une erreur.
- Dans le fichier Excel, une colonne calculée est une **vraie formule** (repérée par « fx ») quand toutes les colonnes qu'elle cite sont dans le fichier : modifiez une cellule et le tableur recalcule. Si elle cite une colonne décochée, elle est écrite comme valeur.
- Un kilométrage qui recule donne un Consommé négatif : c'est le signe d'une saisie à vérifier (anomalie « Kilométrage en régression »).
- Les demandes **rejetées** ne sont jamais dans un fichier (ni référence de relevé, ni dépense), sauf si vous choisissez le statut « Rejetée ».
- La norme de consommation du canevas (Paramètres) est un repère du tableur ; elle n'est pas le critère des anomalies de consommation.
- Les fichiers déjà téléchargés avant cette version avaient les colonnes KM Avant / KM Après décalées d'une ligne : seuls les nouveaux fichiers ont le bon sens (les valeurs de Consommé, Moyenne, Normal KM et Restant, elles, étaient justes).
