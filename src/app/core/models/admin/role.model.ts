/** A dynamic-RBAC role — list view (counts, no permission detail). */
export interface Role {
  id: number;
  name: string;
  label: string;
  description?: string;
  isSystem: boolean;
  isFullAccess: boolean;
  permissionCount?: number;
  userCount?: number;
}

/** Role detail (show) — includes the permission-id set for the edit form's checkbox matrix. */
export interface RoleDetail extends Role {
  permissionIds: number[];
}

export interface RolePayload {
  name: string;
  label: string;
  description?: string | null;
  isFullAccess?: boolean;
  permissionIds?: number[];
}
