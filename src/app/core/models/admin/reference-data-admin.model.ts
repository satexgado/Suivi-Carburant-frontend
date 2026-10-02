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
  /** "Site · Région" — present on GET /sites (see SiteController::siteRow()). */
  label?: string;
}

export interface AdminMotif {
  id: number;
  nom: string;
}

export interface AdminProjet {
  id: number;
  nom: string;
}

export interface AdminTypeVehicule {
  id: number;
  nom: string;
}

export interface AdminMarque {
  id: number;
  nom: string;
  modelesCount: number;
}

export interface AdminModele {
  id: number;
  nom: string;
  marqueId: number;
  marqueNom: string;
}
