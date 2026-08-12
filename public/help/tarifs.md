## À quoi sert cet écran

Cet écran gère les tarifs utilisés pour calculer le prix d'un dossier : les **tarifs de base** (un montant par type de démarche, applicable à tous les clients) et les **tarifs spécifiques** (un montant négocié pour un client donné sur un type de démarche). Quand un dossier est créé, son prix est résolu automatiquement : le tarif spécifique du client s'applique s'il en existe un, sinon c'est le tarif de base qui s'applique.

## Actions principales

- Créer un nouveau tarif de base pour un type de démarche, avec une date d'effet.
- Créer un tarif spécifique pour un client et un type de démarche donnés.
- Repérer d'un coup d'œil le tarif "Actuel" (celui réellement appliqué aujourd'hui) parmi l'historique de chaque type de démarche ou de chaque client.

## Pièges courants

- Les tarifs forment un historique : créer un nouveau tarif ne modifie ni ne supprime l'ancien, il vient simplement le compléter avec une date d'effet — l'ancien tarif reste visible et continue de s'appliquer aux dossiers déjà facturés avec lui.
- Un tarif spécifique marqué **"à revoir"** signale que le tarif de base a changé depuis la création de ce tarif spécifique — c'est une simple alerte informative, le tarif spécifique continue de s'appliquer tel quel tant qu'il n'est pas explicitement mis à jour.
- Changer un tarif de base ne modifie jamais rétroactivement le prix des dossiers déjà créés ; seuls les nouveaux dossiers (ou une confirmation de prix manuelle) utilisent le nouveau montant.
