/** Application roles for Suivi Carburant. */
export enum AppUserRole {
  Admin = 'admin',
  Technicien = 'technicien',
  Responsable = 'responsable',
}

/** Legacy roles kept during backend migration. */
export type LegacyUserRole =
  | 'super_admin'
  | 'admin_branche'
  | 'formateur'
  | 'evaluateur'
  | 'utilisateur_simple';

export type UserRole = AppUserRole | LegacyUserRole;

export const BACKOFFICE_ROLES: UserRole[] = [
  AppUserRole.Admin,
  AppUserRole.Technicien,
  AppUserRole.Responsable,
  'super_admin',
  'admin_branche',
  'formateur',
  'evaluateur',
];
