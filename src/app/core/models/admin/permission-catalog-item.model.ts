/** One row of the code-seeded permission catalog — feeds the role-form's grouped checkbox matrix. */
export interface PermissionCatalogItem {
  id: number;
  name: string;
  label: string;
  description: string | null;
  group: string | null;
}
