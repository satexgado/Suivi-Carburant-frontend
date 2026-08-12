import { PaginationMeta } from '../common/pagination.model';

/** Backoffice notification — a dossier_events row addressed to the current user (see NotificationController@index). */
export interface AppNotification {
  id: number;
  dossierId: number;
  dossierReference: string | null;
  type: string;
  libelle: string;
  auteur: string;
  auteurId: number | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationList {
  data: AppNotification[];
  unreadCount: number;
}

/** Full paginated notifications list (see NotificationController@paginated) — feeds the "Mon profil" page. */
export interface NotificationPage {
  data: AppNotification[];
  meta: PaginationMeta;
  unreadCount: number;
}
