import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OnlineUsersService } from './online-users.service';
import { SKIP_ERROR_HANDLING } from './http/api-error.util';

const ANSWER = {
  windowSeconds: 120,
  count: 2,
  users: [
    { id: 1, name: 'Admin', role: 'admin', roleLabel: 'Administrateur', lastSeenAt: '2026-11-10T10:00:00Z' },
    { id: 2, name: 'Tech', role: 'technicien', roleLabel: 'Technicien', lastSeenAt: '2026-11-10T09:59:30Z' },
  ],
};

describe('OnlineUsersService', () => {
  let service: OnlineUsersService;
  let http: HttpTestingController;

  const requests = () => http.match((r) => r.url.endsWith('/admin/online-users'));

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(OnlineUsersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    http.match(() => true);
  });

  it('does not know the count before the first answer, then holds the list', () => {
    expect(service.loaded()).toBe(false);

    service.refresh();
    requests()[0].flush(ANSWER);

    expect(service.loaded()).toBe(true);
    expect(service.count()).toBe(2);
    expect(service.users().map((u) => u.name)).toEqual(['Admin', 'Tech']);
    expect(service.failed()).toBe(false);
  });

  it('asks silently: a failure is shown in the panel, never as a toast every 30 seconds', () => {
    service.refresh();
    const [request] = requests();

    expect(request.request.headers.has(SKIP_ERROR_HANDLING)).toBe(true);
    request.flush('boom', { status: 500, statusText: 'Server Error' });
    expect(service.failed()).toBe(true);
  });

  it('recovers on the next good answer, keeping the last list while it was failing', () => {
    service.refresh();
    requests()[0].flush(ANSWER);
    service.refresh();
    requests()[0].flush('boom', { status: 500, statusText: 'Server Error' });

    expect(service.failed()).toBe(true);
    expect(service.users()).toHaveLength(2);

    service.refresh();
    requests()[0].flush({ ...ANSWER, count: 1, users: [ANSWER.users[0]] });
    expect(service.failed()).toBe(false);
    expect(service.count()).toBe(1);
  });

  it('polls every 30 seconds while the tab is visible, and not while it is hidden', () => {
    vi.useFakeTimers();
    service.startPolling(TestBed.inject(DestroyRef));

    vi.advanceTimersByTime(OnlineUsersService.POLL_INTERVAL_MS);
    expect(requests()).toHaveLength(1);

    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    vi.advanceTimersByTime(OnlineUsersService.POLL_INTERVAL_MS * 3);
    expect(requests()).toHaveLength(0);
  });
});
