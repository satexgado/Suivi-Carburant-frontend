/** One account seen in the last `windowSeconds` — a name, a role and a time, never a contact detail (OnlineUserController). */
export interface OnlineUser {
  id: number;
  name: string;
  role: string;
  roleLabel: string;
  /** ISO moment of the last request of the account's session. */
  lastSeenAt: string | null;
}

export interface OnlineUsersResponse {
  windowSeconds: number;
  count: number;
  users: OnlineUser[];
}
