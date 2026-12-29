import { describe, expect, it } from 'vitest';
import { Permission } from '../../core/models/auth/permission.enum';
import { mesAcces } from './mes-acces.util';

describe('mesAcces', () => {
  it('writes one sentence per permission held, a wider one replacing the narrower', () => {
    expect(mesAcces(['vehicles:read', 'vehicles:write', 'chauffeurs:read'])).toEqual([
      { titre: 'Parc', icone: 'fa-car', phrases: ['Voir et modifier les véhicules', 'Voir les chauffeurs'] },
    ]);
    expect(mesAcces([])).toEqual([]);
  });

  it('knows every permission of the application (a new one needs its sentence)', () => {
    for (const p of Object.values(Permission)) expect(mesAcces([p]).flatMap((g) => g.phrases), p).toHaveLength(1);
  });
});
