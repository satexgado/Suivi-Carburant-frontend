import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { NotificationStackService } from './notification-stack.service';

describe('identical toasts', () => {
  it('shows the same message once, and another message beside it', () => {
    const stack = TestBed.inject(NotificationStackService);
    const first = stack.push({ variant: 'error', message: 'Réseau indisponible' });

    expect(stack.push({ variant: 'error', message: 'Réseau indisponible' })).toBe(first);
    stack.push({ variant: 'error', message: 'Accès interdit' });
    expect(stack.items()).toHaveLength(2);
    stack.items().forEach((i) => stack.expireNow(i.id));
  });

  it('keeps two undo offers apart', () => {
    const stack = TestBed.inject(NotificationStackService);
    stack.push({ variant: 'action', message: 'Supprimé', onExpire: () => {} });
    stack.push({ variant: 'action', message: 'Supprimé', onExpire: () => {} });

    expect(stack.items()).toHaveLength(2);
    stack.items().forEach((i) => stack.expireNow(i.id));
  });
});
