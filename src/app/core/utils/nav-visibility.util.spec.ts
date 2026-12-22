import { canSeeNavItem } from './nav-visibility.util';
import { NavItem } from '../config/nav-items';
import { AuthService } from '../services/auth.service';

function auth(over: { dirigeEquipe?: boolean; full?: boolean; permissions?: string[] } = {}): AuthService {
  const permissions = over.permissions ?? [];
  return {
    currentUser: { dirigeEquipe: over.dirigeEquipe ?? false },
    isFullAccess: over.full ?? false,
    hasRole: () => true,
    hasAnyPermission: (list: string[]) => over.full || list.some((p) => permissions.includes(p)),
  } as unknown as AuthService;
}

const MATERIEL_PAR_EQUIPE = { label: 'Matériel par équipe', route: '/achats/mon-materiel/equipe', requiresTeamLead: true } as unknown as NavItem;

describe('canSeeNavItem — « Matériel par équipe »', () => {
  it('is hidden from someone who leads no team', () => {
    expect(canSeeNavItem(MATERIEL_PAR_EQUIPE, auth())).toBe(false);
  });

  it('is shown to a team leader', () => {
    expect(canSeeNavItem(MATERIEL_PAR_EQUIPE, auth({ dirigeEquipe: true }))).toBe(true);
  });

  it('is shown to full access, who sees every team without leading any', () => {
    expect(canSeeNavItem(MATERIEL_PAR_EQUIPE, auth({ full: true }))).toBe(true);
  });

  it('still applies the permission list on top of the team rule', () => {
    const item = { ...MATERIEL_PAR_EQUIPE, permissions: ['materiel:etat'] } as unknown as NavItem;
    expect(canSeeNavItem(item, auth({ dirigeEquipe: true }))).toBe(false);
    expect(canSeeNavItem(item, auth({ dirigeEquipe: true, permissions: ['materiel:etat'] }))).toBe(true);
  });
});
