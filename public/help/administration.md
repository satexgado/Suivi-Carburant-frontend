## À quoi sert cet écran

Le module Administration regroupe les réglages qui définissent comment l'application fonctionne pour tout le monde : les données de référence utilisées dans les formulaires (régions, sites, motifs, projets, types de véhicule, marques et modèles), les types de documents attendus en pièce jointe, les seuils de détection d'anomalies, les comptes utilisateurs, les rôles et permissions, et le journal de toutes les actions effectuées dans l'application.

## Actions principales

- **Bibliothèque de fichiers** : consulter et gérer les fichiers (photos, documents) attachés aux demandes de ravitaillement.
- **Types de documents** : définir les pièces jointes, obligatoires ou optionnelles, proposées sur l'écran Saisie en plus des photos du compteur et de la facture. Le réglage « Obligatoire / Optionnel » s'applique aussi à ces deux photos : une photo optionnelle n'est plus exigée par la Saisie (son absence reste signalée comme anomalie), et une photo désactivée n'est plus demandée du tout.
- **Régions et sites** : gérer la hiérarchie région → site utilisée sur Saisie et dans les filtres.
- **Motifs, projets et types de véhicule** : gérer ces trois listes de référence à suggestions (Mode 3 : les plus fréquentes en premier, saisie libre possible).
- **Marques et modèles** : gérer les marques et modèles suggérés sur la fiche véhicule — chaque modèle est rattaché à une marque.
- **Paramètres** : régler les seuils qui pilotent la détection automatique d'anomalies — voir le chapitre dédié « Paramètres » pour le détail de chaque réglage.
- **Utilisateurs** : créer des comptes pour les membres de l'équipe et leur attribuer un rôle.
- **Équipes** : un chef d'équipe suit le matériel des membres de son équipe, dans « Matériel par équipe » ; une personne peut être dans plusieurs équipes. L'écran a trois affichages (« Simple », « Tableau », « Liste »). En « Tableau », glissez une personne d'une colonne à l'autre ; au clavier ou sur téléphone, ouvrez sa fiche puis cochez ses équipes. En « Liste », cochez plusieurs personnes pour les ajouter à une équipe ou les retirer d'une équipe en une fois. Retirer quelqu'un d'une équipe est annulable quelques secondes (« Annuler » dans la notification). Le chef d'équipe n'est pas membre de sa propre équipe, et supprimer une équipe ne déplace aucun matériel.
- **Utilisateurs en ligne** : dans la barre du haut, à côté de la cloche, la pastille verte « N en ligne » donne le nombre de personnes connectées ; un clic ouvre la liste (nom, rôle, « à l'instant » / « il y a 1 min »), et « vous » repère votre propre ligne. Elle n'est visible que par les comptes à accès complet.
- **Rôles & permissions** : créer un rôle (libellé, identifiant, description) et lui attribuer soit l'« Accès complet » (équivalent administrateur — obtient automatiquement toutes les permissions, actuelles et futures), soit un ensemble de permissions individuelles cochées, regroupées par domaine. Les rôles système (ceux fournis avec l'application) sont verrouillés — non modifiables ni supprimables, pour garantir qu'un accès complet reste toujours disponible. L'aperçu d'un rôle liste ses permissions et les utilisateurs qui le portent actuellement.
- **Journal d'activité** : consulter l'historique de toutes les actions effectuées, par qui et quand.
- **Export ravitaillement** : produire les canevas Excel du suivi carburant (FUEL, Team) et des exports personnalisés, avec filtres, colonnes et formules — voir le chapitre dédié « Export ravitaillement ».
- **Import / Export Véhicule** : importer des véhicules en masse et exporter la liste des véhicules — voir le chapitre dédié « Import / Export Véhicule ».

## Pièges courants

- Ce module n'est visible, en totalité ou en partie, que par les comptes ayant les permissions correspondantes — un technicien ou un responsable de validation ne voit qu'une partie de ce menu (ou rien du tout), ce n'est pas une erreur d'affichage.
- « En ligne » veut dire : une page de l'application est ouverte et active (elle interroge le serveur toutes les 30 secondes) depuis moins de 2 minutes. Un onglet fermé ou mis en veille disparaît de la liste en 2 minutes au plus, et une déconnexion la retire aussitôt. La liste ne montre ni coordonnées, ni adresse IP, ni ce que la personne est en train de faire ; l'historique des connexions est dans le Journal d'activité (« Connexion » / « Déconnexion »).
- Supprimer une Région ou une Marque encore utilisée par des Sites ou des Modèles est bloqué tant que ces éléments existent — retirez-les d'abord.
- Toute suppression demande une confirmation, puis reste annulable quelques secondes : cliquez sur « Annuler » dans la notification qui apparaît. Passé ce délai, la suppression est définitive. Si l'élément est encore utilisé, il revient dans la liste avec un message d'explication.
- Renommer une valeur de référence (site, motif, marque…) modifie son libellé pour toutes les demandes déjà enregistrées qui l'utilisent ; ce n'est pas la création d'une nouvelle valeur distincte.
