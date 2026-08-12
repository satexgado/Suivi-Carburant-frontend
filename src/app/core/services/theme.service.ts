import { Injectable, inject, signal } from '@angular/core';
import { StorageService } from './storage.service';

export type AppTheme = 'light' | 'dark';

/**
 * App-wide theme preference (light/dark), persisted via StorageService (SSR-safe).
 * The signal alone doesn't repaint anything — each consumer is responsible for
 * applying `[attr.data-theme]="themeService.theme()"` on its own root element,
 * so adopting this service is opt-in per screen during the redesign rollout.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly storageKey = 'autosuivi-theme';
  private readonly storage = inject(StorageService);

  readonly theme = signal<AppTheme>(this.readStored());

  toggle(): void {
    this.set(this.theme() === 'light' ? 'dark' : 'light');
  }

  set(theme: AppTheme): void {
    this.theme.set(theme);
    this.storage.setItem(this.storageKey, theme);
  }

  private readStored(): AppTheme {
    return this.storage.getItem(this.storageKey) === 'dark' ? 'dark' : 'light';
  }
}
