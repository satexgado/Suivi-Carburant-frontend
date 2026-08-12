import { UserRole } from '../../models/auth/user-role.enum';
import { Permission } from '../../models/auth/permission.enum';
import { BACKOFFICE_NAV_ITEMS, NavItem } from '../../config/nav-items';

/** A single command-palette entry — either a page jump (flattened from BACKOFFICE_NAV_ITEMS)
 * or a "create X" shortcut. `key` matches the ActivityLog action slug for create-commands
 * (so the "most used command" suggestion, which the backend resolves to just a slug, can be
 * looked up locally) — for page-jump commands it's just the route, unused for lookup. */
export interface CommandDefinition {
  key: string;
  label: string;
  icon: string;
  route: (string | number)[];
  roles?: UserRole[];
  permissions?: Permission[];
  requiresFullAccess?: boolean;
}

// 'dossiers:created'/'clients:created' commands removed along with the immatriculation
// domain (see plan step 1). TODO: add a "Créer une demande" command once the
// ravitaillement feature exists (plan §5).
const CREATE_COMMANDS: CommandDefinition[] = [
  { key: 'vehicles:created', label: 'Créer un véhicule', icon: 'fas fa-car', route: ['/vehicles/new'], permissions: [Permission.VehiclesWrite] },
];

function flattenNavItems(items: NavItem[]): CommandDefinition[] {
  return items.flatMap((item) => [
    {
      key: item.route,
      label: item.label,
      icon: item.icon,
      route: [item.route],
      roles: item.roles,
      permissions: item.permissions,
      requiresFullAccess: item.requiresFullAccess,
    },
    ...(item.children ? flattenNavItems(item.children) : []),
  ]);
}

export function buildCommandDefinitions(): CommandDefinition[] {
  return [...flattenNavItems(BACKOFFICE_NAV_ITEMS), ...CREATE_COMMANDS];
}
