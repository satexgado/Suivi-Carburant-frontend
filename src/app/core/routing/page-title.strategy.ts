import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, RouterStateSnapshot, TitleStrategy } from '@angular/router';

export const APP_NAME = 'Suivi Carburant';

/**
 * The browser tab names the screen: « Validation · Suivi Carburant ». The routes already carry a `data.title`; the deepest one wins, and a route
 * without any (login…) keeps the bare application name. Without this every tab, history entry and screen-reader announcement read the same.
 */
@Injectable({ providedIn: 'root' })
export class PageTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.title.setTitle(PageTitleStrategy.compose(PageTitleStrategy.screenTitle(snapshot.root)));
  }

  static compose(screen: string | null): string {
    return screen ? `${screen} · ${APP_NAME}` : APP_NAME;
  }

  /** Deepest `data.title` on the active branch (parents' data is not inherited across routes with a component, so it is read by hand). */
  static screenTitle(route: ActivatedRouteSnapshot): string | null {
    let found: string | null = null;
    for (let current: ActivatedRouteSnapshot | null = route; current; current = current.firstChild) {
      const value = current.data?.['title'];
      if (typeof value === 'string' && value.trim() !== '') found = value;
    }
    return found;
  }
}
