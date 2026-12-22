import { unsavedChangesGuard } from '../../core/unsaved/unsaved-changes.service';
import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

/** Everybody who takes part in the cycle (the screens then narrow what they show to the caller's permissions). */
const PARTICIPANTS = [
  Permission.MaterielDemander,
  Permission.MaterielConsulter,
  Permission.MaterielValider,
  Permission.MaterielEstimer,
  Permission.MaterielApprovisionner,
];

/** Who sees every request and the whole inventory. */
const VIEWERS_ALL = [Permission.MaterielConsulter, Permission.MaterielValider, Permission.MaterielEstimer, Permission.MaterielApprovisionner, Permission.MaterielGerer];

export const ACHATS_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'demandes' },
  {
    path: 'tableau-de-bord',
    loadComponent: () => import('./dashboard/achats-dashboard.component').then((m) => m.AchatsDashboardComponent),
    canActivate: [permissionGuard],
    data: { title: 'Tableau de bord achats', permissions: [Permission.MaterielPrix] },
  },
  {
    path: 'demandes',
    loadComponent: () => import('./demandes/liste/demandes-liste.component').then((m) => m.DemandesListeComponent),
    canActivate: [permissionGuard],
    data: { title: 'Demandes de matériel', permissions: PARTICIPANTS },
  },
  {
    path: 'demandes/nouvelle',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./demandes/nouvelle/nouvelle-demande.component').then((m) => m.NouvelleDemandeComponent),
    canActivate: [permissionGuard],
    data: { title: 'Nouvelle demande de matériel', permissions: [Permission.MaterielDemander] },
  },
  {
    path: 'demandes/:id',
    loadComponent: () => import('./demandes/dossier/demande-page.component').then((m) => m.DemandePageComponent),
    canActivate: [permissionGuard],
    data: { title: 'Demande de matériel', permissions: PARTICIPANTS },
  },
  {
    path: 'traitement',
    loadComponent: () => import('./traitement/traitement.component').then((m) => m.TraitementComponent),
    canActivate: [permissionGuard],
    data: { title: 'Traitement', permissions: [Permission.MaterielEstimer, Permission.MaterielValider, Permission.MaterielApprovisionner] },
  },
  {
    path: 'fournisseurs',
    loadComponent: () => import('./fournisseurs/fournisseurs.component').then((m) => m.FournisseursComponent),
    canActivate: [permissionGuard],
    data: { title: 'Fournisseurs', permissions: [...VIEWERS_ALL, Permission.MaterielCatalogue] },
  },
  {
    path: 'fournisseurs/:id',
    loadComponent: () => import('./fournisseurs/fiche/fiche-fournisseur.component').then((m) => m.FicheFournisseurComponent),
    canActivate: [permissionGuard],
    data: { title: 'Fournisseur', permissions: [...VIEWERS_ALL, Permission.MaterielCatalogue] },
  },
  {
    path: 'mon-materiel/equipe',
    loadComponent: () => import('./materiel/equipe/equipe-materiel.component').then((m) => m.EquipeMaterielComponent),
    canActivate: [permissionGuard],
    data: { title: 'Matériel par équipe', permissions: [Permission.MaterielEtat] },
  },
  {
    path: 'mon-materiel',
    loadComponent: () => import('./materiel/mon/mon-materiel.component').then((m) => m.MonMaterielComponent),
    canActivate: [permissionGuard],
    data: { title: 'Mon matériel', permissions: [Permission.MaterielDemander, Permission.MaterielEtat] },
  },
  {
    path: 'inventaire',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./materiel/inventaire/inventaire.component').then((m) => m.InventaireComponent),
    canActivate: [permissionGuard],
    data: { title: 'Inventaire du matériel', permissions: VIEWERS_ALL },
  },
  {
    path: 'materiel-par-projet',
    loadComponent: () => import('./materiel/par-projet/par-projet.component').then((m) => m.ParProjetComponent),
    canActivate: [permissionGuard],
    data: { title: 'Matériel par projet', permissions: VIEWERS_ALL },
  },
  {
    path: 'materiel-par-article',
    loadComponent: () => import('./materiel/par-article/par-article.component').then((m) => m.ParArticleComponent),
    canActivate: [permissionGuard],
    data: { title: 'Matériel par article', permissions: VIEWERS_ALL },
  },
  {
    path: 'projets-categories',
    loadComponent: () => import('./materiel/projets-categories/projets-categories.component').then((m) => m.ProjetsCategoriesComponent),
    canActivate: [permissionGuard],
    data: { title: 'Projets × catégories', permissions: VIEWERS_ALL },
  },
  {
    path: 'inventaire/ajouter',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./materiel/parc-existant/parc-existant.component').then((m) => m.ParcExistantComponent),
    canActivate: [permissionGuard],
    data: { title: 'Ajouter du matériel existant', permissions: [Permission.MaterielApprovisionner, Permission.MaterielGerer] },
  },
  {
    path: 'inventaire/:id',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./materiel/fiche/fiche-materiel.component').then((m) => m.FicheMaterielComponent),
    canActivate: [permissionGuard],
    // The holder of a piece opens it from « Mon matériel » without seeing the whole inventory (the server narrows the file).
    data: { title: 'Fiche du matériel', permissions: [...VIEWERS_ALL, Permission.MaterielDemander, Permission.MaterielEtat] },
  },
];
