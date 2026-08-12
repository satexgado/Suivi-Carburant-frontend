/** A user managed via the admin module (AutoSuivi domain only — legacy JCI accounts never appear here). */
export interface AdminUser {
  id: number;
  name: string;
  username: string;
  email?: string;
  telephone?: string;
  role: string;
  roleLabel: string;
  isActive: boolean;
  clientId?: number;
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
  clientId?: number | null;
  isActive?: boolean;
}
