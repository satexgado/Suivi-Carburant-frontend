/**
 * Payload for PATCH /user (self-service "Mon profil" name/password update).
 * `password_confirmation` is deliberately snake_case — Laravel's `confirmed`
 * validation rule hardcodes that exact sibling-field name, unlike every
 * other payload in this app which is camelCase.
 */
export interface ProfileUpdatePayload {
  name?: string;
  currentPassword?: string;
  password?: string;
  password_confirmation?: string;
}
