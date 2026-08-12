/** Lowercase, accents stripped, non [a-z0-9] runs collapsed to a single dot — mirrors the backfill in 2026_08_04_091000_add_username_phone_to_users_table.php. */
function slugify(value: string): string {
  const ascii = value.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return ascii
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
}

/** Editable suggestion for the account-creation form's username field — final uniqueness is checked server-side on submit. */
export function suggestUsername(client: { nom: string; prenom?: string; nomLegal?: string; email?: string }): string {
  const base = slugify(`${client.prenom ?? ''}.${client.nom}`.trim());

  if (base) {
    return base;
  }

  const fallback = slugify(client.nomLegal ?? '');
  if (fallback) {
    return fallback;
  }

  return client.email ? slugify(client.email.split('@')[0]) : '';
}
