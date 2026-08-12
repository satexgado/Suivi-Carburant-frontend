/** A resolved EntityView row — shared shape between the command palette's suggestions
 * (global-search) and the dashboard's "Reprendre où j'en étais" widget. */
export interface EntityViewItem {
  type: 'client' | 'vehicle' | 'dossier';
  id: number;
  label: string;
  meta: string;
  route: (string | number)[];
}
