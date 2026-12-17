import { Permission } from '../models/auth/permission.enum';
import { NOTIFICATION_PERMISSIONS } from './notification-permissions';

describe('NOTIFICATION_PERMISSIONS', () => {
  it('lets every account that takes part in « Achats et matériel » see its notifications', () => {
    // Regression: the bell used to be shown to the fuel permissions only, so a requester, the DG or the buyer never saw a notification.
    const participants = Object.values(Permission).filter((p) => p.startsWith('materiel:') && p !== Permission.MaterielCatalogue && p !== Permission.MaterielPrix);

    expect(participants.length).toBeGreaterThan(0);
    for (const permission of participants) {
      expect(NOTIFICATION_PERMISSIONS, permission).toContain(permission);
    }
  });

  it('keeps the fuel module accounts', () => {
    expect(NOTIFICATION_PERMISSIONS).toEqual(expect.arrayContaining([Permission.RavitaillementRead, Permission.RavitaillementWrite, Permission.RavitaillementValidate]));
  });
});
