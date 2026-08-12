/** Application roles for back-office and client portal. */
export enum AppUserRole {
  Admin = 'admin',
  Agent = 'agent',
  Viewer = 'viewer',
  Client = 'client',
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
  AppUserRole.Agent,
  AppUserRole.Viewer,
  'super_admin',
  'admin_branche',
  'formateur',
  'evaluateur',
];
