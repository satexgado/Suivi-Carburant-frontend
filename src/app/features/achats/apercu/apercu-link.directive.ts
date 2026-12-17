import { LocationStrategy } from '@angular/common';
import { Directive, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { Apercu, ApercuService, apercuCommands } from './apercu.service';

/**
 * A request or piece code: a plain click opens the side panel; the address stays real, so Ctrl+click, middle click and
 * « ouvrir dans un nouvel onglet » still reach the page.
 */
@Directive({
  selector: 'a[appApercuDemande], a[appApercuPiece]',
  host: { '[attr.href]': 'href()', '(click)': 'ouvrir($event)' },
})
export class ApercuLinkDirective {
  private readonly apercu = inject(ApercuService);
  private readonly router = inject(Router);
  private readonly location = inject(LocationStrategy);

  readonly appApercuDemande = input<number>();
  readonly appApercuPiece = input<number>();
  readonly apercuState = input<object>();

  private readonly cible = computed<Apercu>(() => {
    const demande = this.appApercuDemande();
    return demande != null ? { type: 'demande', id: demande, state: this.apercuState() } : { type: 'piece', id: this.appApercuPiece()! };
  });
  protected readonly href = computed(() => this.location.prepareExternalUrl(this.router.serializeUrl(this.router.createUrlTree(apercuCommands(this.cible())))));

  protected ouvrir(event: MouseEvent): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    this.apercu.ouvrir(this.cible());
  }
}
