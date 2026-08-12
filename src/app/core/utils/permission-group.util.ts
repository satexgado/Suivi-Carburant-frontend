import { PermissionCatalogItem } from '../models/admin/permission-catalog-item.model';

export interface PermissionGroup {
  group: string;
  items: PermissionCatalogItem[];
}

/** Groups a role's permission-id set by category, using the code-seeded catalog for labels. */
export function groupPermissionsByCatalog(ids: number[], catalog: PermissionCatalogItem[]): PermissionGroup[] {
  const idSet = new Set(ids);
  const selected = catalog.filter((item) => idSet.has(item.id));
  const byGroup = new Map<string, PermissionCatalogItem[]>();
  for (const item of selected) {
    const key = item.group ?? 'Autres';
    byGroup.set(key, [...(byGroup.get(key) ?? []), item]);
  }
  return Array.from(byGroup.entries()).map(([group, items]) => ({ group, items }));
}
