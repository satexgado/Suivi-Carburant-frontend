import { TestBed } from '@angular/core/testing';
import { NARROW_MAX_WIDTH, narrowScreen } from './narrow-screen';

describe('narrowScreen', () => {
  const original = window.matchMedia;

  afterEach(() => {
    window.matchMedia = original;
  });

  function mockMedia(matches: boolean) {
    let listener: ((e: MediaQueryListEvent) => void) | null = null;
    const query = {
      matches,
      addEventListener: (_: string, l: (e: MediaQueryListEvent) => void) => (listener = l),
      removeEventListener: () => (listener = null),
    };
    window.matchMedia = vi.fn().mockReturnValue(query);
    return { fire: (value: boolean) => listener?.({ matches: value } as MediaQueryListEvent) };
  }

  it('asks the 760px query and follows the window as it is resized', () => {
    const media = mockMedia(false);
    const signal = TestBed.runInInjectionContext(() => narrowScreen());
    expect(window.matchMedia).toHaveBeenCalledWith(`(max-width: ${NARROW_MAX_WIDTH}px)`);
    expect(NARROW_MAX_WIDTH).toBe(760);
    expect(signal()).toBe(false);
    media.fire(true);
    expect(signal()).toBe(true);
  });

  it('starts narrow when the window already is', () => {
    mockMedia(true);
    expect(TestBed.runInInjectionContext(() => narrowScreen())()).toBe(true);
  });
});
