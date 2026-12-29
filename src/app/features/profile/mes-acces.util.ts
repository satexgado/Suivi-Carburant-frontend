import { Permission } from '../../core/models/auth/permission.enum';

export interface AccesGroupe {
  titre: string;
  icone: string;
  phrases: string[];
}

interface Acces {
  permission: Permission;
  phrase: string;
  /** Said already by this wider permission, when it is held too. */
  comprisDans?: Permission;
}

const GROUPES: { titre: string; icone: string; acces: Acces[] }[] = [
  {
    titre: 'Carburant',
    icone: 'fa-gas-pump',
    acces: [
      { permission: Permission.RavitaillementWrite, phrase: 'Saisir une demande de carburant' },
      { permission: Permission.RavitaillementRead, phrase: 'Voir les demandes de carburant' },
      { permission: Permission.RavitaillementValidate, phrase: 'Valider ou rejeter les demandes' },
      { permission: Permission.AnomaliesRead, phrase: 'Voir les anomalies' },
      { permission: Permission.FinancesRead, phrase: 'Voir les dépenses (Finances)' },
    ],
  },
  {
    titre: 'Parc',
    icone: 'fa-car',
    acces: [
      { permission: Permission.VehiclesRead, phrase: 'Voir les véhicules', comprisDans: Permission.VehiclesWrite },
      { permission: Permission.VehiclesWrite, phrase: 'Voir et modifier les véhicules' },
      { permission: Permission.ChauffeursRead, phrase: 'Voir les chauffeurs', comprisDans: Permission.ChauffeursManage },
      { permission: Permission.ChauffeursManage, phrase: 'Voir et modifier les chauffeurs' },
    ],
  },
  {
    titre: 'Achats et matériel',
    icone: 'fa-boxes',
    acces: [
      { permission: Permission.MaterielDemander, phrase: 'Demander du matériel et suivre ses demandes' },
      { permission: Permission.MaterielValider, phrase: 'Valider ou rejeter les demandes de matériel' },
      { permission: Permission.MaterielEstimer, phrase: 'Estimer les prix' },
      { permission: Permission.MaterielApprovisionner, phrase: 'Commander, recevoir et remettre le matériel' },
      { permission: Permission.MaterielConsulter, phrase: 'Voir toutes les demandes et l’inventaire' },
      { permission: Permission.MaterielPrix, phrase: 'Voir les prix et les montants' },
      { permission: Permission.MaterielEtat, phrase: 'Signaler l’état du matériel' },
      { permission: Permission.MaterielGerer, phrase: 'Agir sur le matériel à la place de la personne qui le détient' },
      { permission: Permission.MaterielCatalogue, phrase: 'Gérer le catalogue d’articles' },
    ],
  },
  {
    titre: 'Administration',
    icone: 'fa-cog',
    acces: [
      { permission: Permission.EquipesGerer, phrase: 'Composer les équipes' },
      { permission: Permission.ReferenceDataManage, phrase: 'Gérer les listes : régions, sites, motifs, projets, marques' },
      { permission: Permission.DocumentTypesManage, phrase: 'Gérer les types de documents' },
      { permission: Permission.SettingsManage, phrase: 'Modifier les paramètres, dont le prix du litre' },
    ],
  },
];

/** What an account may do, in plain sentences, from the permissions it holds (never from the name of its role). */
export function mesAcces(permissions: readonly string[]): AccesGroupe[] {
  const a = (p?: Permission) => p !== undefined && permissions.includes(p);
  return GROUPES.map(({ titre, icone, acces }) => ({
    titre,
    icone,
    phrases: acces.filter((x) => a(x.permission) && !a(x.comprisDans)).map((x) => x.phrase),
  })).filter((g) => g.phrases.length > 0);
}
