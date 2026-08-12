/** Legal name if set (professional clients), otherwise "nom prénom" — the one shared fallback used everywhere a client's display name is shown. */
export function clientDisplayName(client: { nomLegal?: string; nom: string; prenom?: string }): string {
  return client.nomLegal ?? `${client.nom} ${client.prenom ?? ''}`.trim();
}
