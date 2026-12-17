export interface AppNotification {
  id: string;
  data: {
    message: string;
    demandeId: number;
    /** In-app route to open on click (module « Achats et matériel »); absent for the fuel notifications. */
    route?: string;
    [key: string]: unknown;
  };
  readAt: string | null;
  createdAt: string;
}
