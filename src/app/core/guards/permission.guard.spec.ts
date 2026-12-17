import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { of } from 'rxjs';
import { Permission } from '../models/auth/permission.enum';
import { AuthService } from '../services/auth.service';
import { NotificationStackService } from '../../shared/ui/notification-stack/notification-stack.service';
import { permissionGuard, resolveFallbackRoute } from './permission.guard';

/** The guard reads permissions only through these AuthService members — the real service needs a session. */
function fakeAuth(held: string[], fullAccess = false) {
  return {
    isFullAccess: fullAccess,
    hasPermission: (p: string) => fullAccess || held.includes(p),
    hasAnyPermission: (list: string[]) => fullAccess || list.some((p) => held.includes(p)),
    logout: vi.fn(() => of(null)),
  };
}

describe('permissionGuard', () => {
  let router: { navigate: ReturnType<typeof vi.fn> };

  function run(auth: ReturnType<typeof fakeAuth>, data: Record<string, unknown>): boolean {
    router = { navigate: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router },
      ],
    });
    return TestBed.runInInjectionContext(() => permissionGuard({ data } as unknown as ActivatedRouteSnapshot, {} as never)) as boolean;
  }

  it('lets through a user holding any one of the required permissions', () => {
    expect(run(fakeAuth([Permission.VehiclesWrite]), { permissions: [Permission.VehiclesWrite, Permission.ChauffeursManage] })).toBe(true);
  });

  it('lets through a route that requires nothing', () => {
    expect(run(fakeAuth([]), {})).toBe(true);
  });

  it('refuses a validate-only user on « À régulariser » and sends them to their own screen', () => {
    // U-01: the route is reserved to whoever can link records (vehicles:write / chauffeurs:manage).
    const allowed = run(fakeAuth([Permission.RavitaillementValidate]), { permissions: [Permission.VehiclesWrite, Permission.ChauffeursManage] });

    expect(allowed).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/validation']);
  });

  it('tells the user why the page changed when it sends them to their own screen', () => {
    run(fakeAuth([Permission.RavitaillementValidate]), { permissions: [Permission.VehiclesWrite] });

    const stack = TestBed.inject(NotificationStackService);
    expect(stack.items().map((n) => n.message)).toEqual([expect.stringContaining('pas accès')]);
  });

  it('requires full access when the route says so, whatever the delegable permissions', () => {
    expect(run(fakeAuth([Permission.SettingsManage]), { requiresFullAccess: true })).toBe(false);
  });

  it('lets a full-access account through a full-access route', () => {
    expect(run(fakeAuth([], true), { requiresFullAccess: true })).toBe(true);
  });

  it('logs out an account that holds no permission at all instead of looping', () => {
    const auth = fakeAuth([]);
    const allowed = run(auth, { permissions: [Permission.RavitaillementRead] });

    expect(allowed).toBe(false);
    expect(auth.logout).toHaveBeenCalledOnce();
    expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { reason: 'no-access' } });
  });
});

describe('resolveFallbackRoute', () => {
  const asAuth = (held: string[]) => fakeAuth(held) as unknown as AuthService;

  it('follows the priority order of the landing table', () => {
    expect(resolveFallbackRoute(asAuth([Permission.RavitaillementWrite, Permission.RavitaillementRead]))).toBe('/saisie');
    expect(resolveFallbackRoute(asAuth([Permission.RavitaillementRead]))).toBe('/historique');
    expect(resolveFallbackRoute(asAuth([Permission.VehiclesWrite]))).toBe('/historique/a-regulariser');
  });

  it('returns null when nothing opens a screen', () => {
    expect(resolveFallbackRoute(asAuth([]))).toBeNull();
  });
});
