export interface AppNotification {
  id: string;
  data: {
    message: string;
    demandeId: number;
    [key: string]: unknown;
  };
  readAt: string | null;
  createdAt: string;
}
