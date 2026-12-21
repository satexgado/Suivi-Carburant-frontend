import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { OnboardingService } from '../../../core/services/onboarding.service';
import { OnboardingTourComponent } from './onboarding-tour.component';

describe('OnboardingTourComponent', () => {
  const complete = vi.fn(() => of(null));

  beforeEach(() => {
    vi.useFakeTimers();
    // Neither exists in the test DOM.
    Element.prototype.scrollIntoView = () => undefined;
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    complete.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isFullAccess: false, hasAnyPermission: () => true } },
        { provide: OnboardingService, useValue: { complete } },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    document.querySelectorAll('.overlay-backdrop').forEach((el) => el.remove());
  });

  it('waits while a panel is open, without being dismissed, then shows its step', () => {
    const panel = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'overlay-backdrop' }));
    const fixture = TestBed.createComponent(OnboardingTourComponent);
    fixture.componentRef.setInput('steps', [{ targetSelector: 'body', title: 'Menu', body: 'Ici', route: '/', placement: 'bottom' }]);
    fixture.detectChanges();
    const bulle = () => (fixture.nativeElement as HTMLElement).querySelector('.onboarding-tour__popover');

    expect(bulle()).toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(complete).not.toHaveBeenCalled();

    panel.remove();
    vi.advanceTimersByTime(400);
    fixture.detectChanges();
    expect(bulle()).not.toBeNull();
  });
});
