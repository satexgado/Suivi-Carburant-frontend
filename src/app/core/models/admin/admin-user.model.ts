/** A user managed via the admin module (Suivi Carburant domain only — legacy JCI accounts never appear here). */
export interface AdminUser {
  id: number;
  name: string;
  username: string;
  email?: string;
  telephone?: string;
  role: string;
  roleLabel: string;
  isActive: boolean;
  createdAt: string;
  /** Concurrent-edit detection (admin/users polling + optimistic-lock writes) — see AdminUserResource. */
  updatedAt: string;
}

export interface AdminUserPayload {
  name: string;
  username: string;
  email?: string;
  telephone?: string;
  password?: string;
  role: string;
  isActive?: boolean;
}
