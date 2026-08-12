/** Subtle physical "click" on mobile toggle-switch/chip interactions (plan Bloc H) — silent no-op on desktop or unsupported browsers, no feature detection needed by callers. */
export function vibrateTap(): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(10);
  }
}
