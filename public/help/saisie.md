## À quoi sert cet écran

Cet écran sert à créer une nouvelle demande de ravitaillement carburant. Tous les champs numérotés sont obligatoires avant l'envoi, et un panneau latéral affiche en direct un contrôle automatique des anomalies pendant la saisie.

## Actions principales

- Renseigner la date, le matricule, le type de carburant, le chauffeur, la région, le site, le projet, le motif, le kilométrage avant ravitaillement et le montant demandé. La quantité de litres n'est plus saisie manuellement : elle est calculée automatiquement (montant ÷ prix du litre en vigueur pour ce type de carburant) et figée sur la demande dès sa création.
- Le champ **Type de carburant** (Essence/Gasoil) se remplit et se verrouille automatiquement dès que le matricule tapé correspond à un véhicule actif reconnu — c'est alors le type de carburant de ce véhicule qui s'applique, sans possibilité de le modifier. Si le matricule ne correspond à aucun véhicule reconnu, le champ reste modifiable et devient obligatoire.
- Joindre la photo du compteur kilométrique et la photo de la facture précédente (**obligatoires par défaut** : l'envoi est bloqué tant qu'elles manquent), ainsi que tout document supplémentaire configuré par l'administrateur. Chaque justificatif suit le réglage « Obligatoire / Optionnel » de l'écran *Types de documents* : un justificatif marqué « facultatif » peut rester vide, un justificatif obligatoire bloque l'envoi tant qu'il manque. Une photo absente reste toujours signalée au responsable comme anomalie (« Facture manquante », « Photo du compteur manquante »), même si elle est facultative.
- Matricule, chauffeur et motif sont des champs à suggestions (Mode 3) : les valeurs les plus fréquentes apparaissent en premier, avec une recherche, et il reste possible de saisir une valeur inédite.
- **Pré-remplissage intelligent** : dès que vous choisissez un matricule, le formulaire présélectionne le chauffeur, la région, le site, le projet et le motif les plus probables d'après l'historique de ce véhicule (une petite ligne « Pré-rempli · … » le signale sous chaque champ concerné). Rien de ce que vous avez saisi vous-même n'est jamais écrasé. Dans les listes, les choix probables passent en tête (« Ont déjà conduit ce véhicule », « Sites habituels de ce véhicule », groupe « Probables » pour la région et le projet). Si vous choisissez le chauffeur en premier, ses véhicules et lieux habituels sont proposés en tête. À l'ouverture, région, site et projet reprennent ceux de votre dernière saisie.
- Sous le kilométrage, le dernier relevé connu du véhicule s'affiche dès le matricule choisi (avec une alerte si la valeur saisie est inférieure) ; sous le montant, le montant habituel et le dernier montant peuvent être repris d'un clic.
- Choisir un site renseigne automatiquement sa région ; changer la région à la main retire un site d'une autre région.
- Consulter le panneau « Contrôle automatique » : il affiche en direct les anomalies que la demande déclencherait avec les valeurs actuellement saisies.
- Consulter le panneau « Référence véhicule » : dernier relevé kilométrique connu pour ce matricule, plafond autorisé et seuil de consommation, à titre de repère.
- Envoyer la demande pour validation une fois tous les champs remplis.

## Pièges courants

- Le contrôle automatique est informatif : il n'empêche pas l'envoi de la demande même s'il signale une anomalie — la détection définitive et le blocage éventuel se jouent à l'écran Validation.
- Un matricule ou un chauffeur saisi qui ne correspond à aucune fiche existante est accepté quand même ; la demande apparaîtra ensuite comme « sans véhicule/chauffeur lié » dans Historique. Une fois rattachée à la bonne fiche (ou si la saisie correspond déjà à une fiche), la demande affiche le matricule et le nom de la fiche, et non la saisie d'origine.
- Si vous quittez l'écran sans envoyer, un brouillon est sauvegardé automatiquement et vous sera proposé à la restauration à votre retour.
