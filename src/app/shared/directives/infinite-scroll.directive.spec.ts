import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { InfiniteScrollDirective } from './infinite-scroll.directive';

/** A controllable IntersectionObserver: the test decides when the sentinel is seen. */
class FakeObserver {
  static instances: FakeObserver[] = [];
  disconnected = false;
  constructor(
    private readonly callback: (entries: Partial<IntersectionObserverEntry>[]) => void,
    readonly options?: IntersectionObserverInit,
  ) {
    FakeObserver.instances.push(this);
  }
  observe(): void {}
  disconnect(): void {
    this.disconnected = true;
  }
  see(isIntersecting: boolean): void {
    this.callback([{ isIntersecting }]);
  }
  static get live(): FakeObserver[] {
    return FakeObserver.instances.filter((o) => !o.disconnected);
  }
}

@Component({
  imports: [InfiniteScrollDirective],
  template: `<div appInfiniteScroll scrollMargin="120px" [scrollDisabled]="disabled()" (appInfiniteScroll)="reached = reached + 1"></div>`,
})
class HostComponent {
  readonly disabled = signal(false);
  reached = 0;
}

describe('InfiniteScrollDirective', () => {
  beforeEach(() => {
    FakeObserver.instances = [];
    vi.stubGlobal('IntersectionObserver', FakeObserver);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('asks for the next page each time the sentinel comes into view', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();

    expect(FakeObserver.live).toHaveLength(1);
    expect(FakeObserver.live[0].options?.rootMargin).toBe('120px');

    FakeObserver.live[0].see(false);
    expect(fixture.componentInstance.reached).toBe(0);
    FakeObserver.live[0].see(true);
    expect(fixture.componentInstance.reached).toBe(1);
  });

  it('stops observing while disabled and observes afresh when re-enabled (a short page keeps loading)', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();

    fixture.componentInstance.disabled.set(true);
    await fixture.whenStable();
    expect(FakeObserver.live).toHaveLength(0);

    fixture.componentInstance.disabled.set(false);
    await fixture.whenStable();
    expect(FakeObserver.live).toHaveLength(1);
  });

  it('disconnects when the view is destroyed', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();

    fixture.destroy();

    expect(FakeObserver.live).toHaveLength(0);
  });
});
