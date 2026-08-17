/** Admin CRUD shapes for the Saisie form's reference data — see RegionController/SiteController/MotifController. */
export interface AdminRegion {
  id: number;
  nom: string;
  sitesCount: number;
}

export interface AdminSite {
  id: number;
  nom: string;
  regionId: number;
  regionNom: string;
}

export interface AdminMotif {
  id: number;
  nom: string;
}
