## À quoi sert cet écran

Cet écran regroupe les réglages globaux qui pilotent la détection automatique d'anomalies sur les demandes de ravitaillement, le calcul automatique de la quantité de litres, ainsi qu'une valeur utilisée par l'export « canevas FUEL ». Ce sont des réglages **globaux** : ils s'appliquent à tous les véhicules, tous les sites et toutes les régions de la même façon — pas de réglage par véhicule ou par site.

## Les 7 paramètres, un par un

- **Prix du litre — Essence (FCFA)** et **Prix du litre — Gasoil (FCFA)** — deux réglages indépendants utilisés pour calculer automatiquement la quantité de litres d'une demande (litres = montant demandé ÷ prix du litre correspondant). Le prix appliqué dépend du type de carburant du véhicule concerné (Essence ou Gasoil) — ou du type saisi manuellement quand la plaque tapée sur Saisie ne correspond à aucun véhicule reconnu. Ce prix est figé sur chaque demande au moment de sa création : modifier l'un ou l'autre réglage n'a aucun effet rétroactif sur les demandes déjà créées. Un responsable ou un administrateur peut corriger ce prix figé sur une demande individuelle tant qu'elle n'a pas été validée ou rejetée.

- **Plafond autorisé (FCFA)** — montant au-delà duquel une demande déclenche l'anomalie « Montant supérieur au plafond ». Comparaison directe et immédiate : dès que le montant saisi dépasse ce plafond, l'anomalie se déclenche, sans dépendre d'aucun historique. Valeur par défaut : 300.

- **Seuil de consommation (multiplicateur)** — utilisé pour l'anomalie « Consommation anormale », uniquement quand un véhicule a **déjà assez d'historique** (voir « Fenêtre d'historique » ci-dessous). La consommation de la demande en cours est comparée à **la moyenne historique du véhicule × ce multiplicateur**. Si elle la dépasse, l'anomalie se déclenche. Un multiplicateur plus bas (ex. 1.1) rend la détection plus stricte ; plus haut (ex. 1.5) la rend plus tolérante aux variations normales. Valeur par défaut : 1.3 (30 % au-dessus de la moyenne du véhicule).

- **Fenêtre d'historique (nb de demandes)** — nombre de demandes précédentes du véhicule utilisées pour calculer sa consommation moyenne « normale ». Une fenêtre plus large lisse la moyenne (moins sensible à un pic ponctuel) ; une fenêtre plus étroite la rend plus réactive aux évolutions récentes (usure du véhicule, changement de trajet habituel…). Valeur par défaut : 5 demandes.

- **Consommation max. de repli (L/100km)** — seuil de secours utilisé **seulement** quand le véhicule n'a pas encore assez d'historique pour qu'une moyenne soit fiable (voir la section suivante pour le détail exact du basculement). C'est le filet de sécurité minimal pour un véhicule neuf ou peu utilisé. Valeur par défaut : 14 L/100km.

- **Norme de consommation (km/L)** — **n'intervient dans aucune détection d'anomalie.** Utilisée uniquement par l'export « canevas FUEL » (et citable dans une formule sous le nom [Norme km/L]) (écran Export ravitaillement) pour calculer les colonnes « Normal KM » (= litres saisis × cette norme) et « Restant » (= Normal KM − kilomètres réellement parcourus). Valeur par défaut : 8 km/L. Attention à l'unité : c'est l'inverse de la consommation de repli ci-dessus (km par litre, et non litres par 100 km) — une norme plus haute signifie un véhicule plus économe, alors qu'un seuil de repli plus haut signifie qu'on tolère plus de consommation.

## Comment ces paramètres s'articulent pour « Consommation anormale »

L'anomalie « Consommation anormale » suit une logique en cascade, selon la quantité d'historique disponible pour le véhicule concerné :

- **Cas 1 — Aucune demande précédente** pour ce véhicule → aucune vérification de consommation n'est possible (rien à comparer), l'anomalie ne peut pas se déclencher sur cette demande.
- **Cas 2 — Une seule demande précédente** (historique insuffisant, moins de 2) → bascule directement sur le seuil absolu « Consommation max. de repli », sans tenir compte du multiplicateur ni de la fenêtre d'historique.
- **Cas 3 — Deux demandes précédentes ou plus** → calcule une moyenne glissante sur les dernières demandes (jusqu'à la « Fenêtre d'historique »), puis compare la consommation courante à **moyenne × multiplicateur**. Si, pour une raison quelconque, aucune moyenne exploitable n'a pu être calculée (ex. le kilométrage recule sur toutes les paires de l'historique), l'application retombe aussi, par sécurité, sur le seuil absolu de repli.

Autrement dit : **« Consommation max. de repli » et « Seuil de consommation (multiplicateur) » ne s'appliquent jamais en même temps sur une même demande** — c'est l'un ou l'autre, selon que le véhicule a ou non assez d'historique.

## Pièges courants

- Modifier un paramètre ne recalcule **pas rétroactivement** les anomalies déjà enregistrées sur des demandes passées. Seules les demandes créées (ou recalculées parce qu'une nouvelle demande du même véhicule à la même date vient d'être ajoutée) après le changement sont concernées.
- Cet écran n'est visible que par les comptes ayant la permission de gestion des paramètres — un technicien ou un responsable de validation ne le voit pas, ce n'est pas une erreur d'affichage. En revanche, le « Plafond autorisé » et la « Consommation max. de repli » sont affichés en lecture seule dans le panneau « Référence véhicule » du formulaire Saisie, visibles par toute personne pouvant créer une demande, pour donner un repère au moment de la saisie.
- Ne pas confondre les deux seuils de consommation : le multiplicateur est **relatif** (il s'adapte à l'historique propre de chaque véhicule), alors que le seuil de repli est **absolu** (la même valeur en L/100km pour tous les véhicules sans historique) — ce sont deux garde-fous complémentaires, pas deux façons de régler la même chose.
