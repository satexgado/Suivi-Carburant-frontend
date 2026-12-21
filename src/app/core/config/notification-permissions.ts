import { Permission } from '../models/auth/permission.enum';

/** Who receives notifications: the fuel module and the « Achats et matériel » module both write to the bell and the notifications page. */
export const NOTIFICATION_PERMISSIONS: Permission[] = [
  Permission.RavitaillementRead,
  Permission.RavitaillementWrite,
  Permission.RavitaillementValidate,
  Permission.MaterielDemander,
  Permission.MaterielEstimer,
  Permission.MaterielValider,
  Permission.MaterielApprovisionner,
  Permission.MaterielConsulter,
  Permission.MaterielEtat,
  Permission.MaterielGerer,
];
