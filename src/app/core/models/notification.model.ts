export type NotificationModule = 'carburant' | 'achats' | 'messages';

export interface AppNotification {
  id: string;
  data: {
    message: string;
    demandeId: number;
    /** In-app route to open on click (module « Achats et matériel »); absent for the fuel notifications. */
    route?: string;
    [key: string]: unknown;
  };
  /** The sentence in two parts: what happened, then its explanation (a reason, a reference). */
  titre: string;
  detail: string | null;
  module: NotificationModule;
  /** Same `cle` on the same day = one line on the screen; `titre` holds « {n} », `objet` names this one. */
  groupe: { cle: string; titre: string; objet: string } | null;
  readAt: string | null;
  createdAt: string;
}
