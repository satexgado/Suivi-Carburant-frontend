export interface Branche {
  id: number;
  nom: string;
  description?: string;
  parent_id?: number;
  parent?: Branche;
}
