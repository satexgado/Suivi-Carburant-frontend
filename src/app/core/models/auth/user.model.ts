import { UserRole } from './user-role.enum';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  /** Set when role is Client — links portal user to a client record. */
  clientId?: number;
  /** Resolved server-side from the dynamic-RBAC role's permission set (or every Permission value, if isFullAccess). */
  permissions: string[];
  /** True only for a role with is_full_access — the sole gate for the admin module. */
  isFullAccess: boolean;
  /** ISO timestamp, null until the user finishes or skips the onboarding tour (see OnboardingService). */
  onboardingCompletedAt: string | null;
  /** Per-user dashboard widget layout (see WorkspaceProfileService). Null until the user customizes it at least once. */
  workspacePreferences: {
    dashboardLayout: { widgets: string[] } | null;
  } | null;
}
