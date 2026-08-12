import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmptyStateComponent } from '../../../shared';
import { PortalTitulaireService } from '../data/portal-titulaire.service';
import { NotificationService } from '../../../core/services/notification.service';
import { Titulaire, TitulaireType } from '../../../core/models/titulaire/titulaire.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';

/**
 * "Mes titulaires" — third parties the client manages a vehicle for (see
 * PortalTitulaireController::index()). Each row links to the existing
 * PortalTitulaireDetailComponent, which already scopes vehicles/dossiers to
 * both this client AND that titulaire — nothing to re-implement here.
 */
@Component({
  selector: 'app-portal-titulaires-list',
  imports: [RouterLink, EmptyStateComponent, DsCardComponent, DsBadgeComponent],
  templateUrl: './portal-titulaires-list.component.html',
  styleUrl: './portal-titulaires-list.component.scss',
})
export class PortalTitulairesListComponent implements OnInit {
  private readonly portalTitulaireService = inject(PortalTitulaireService);
  private readonly notifications = inject(NotificationService);
  protected readonly TitulaireType = TitulaireType;

  protected readonly titulaires = signal<Titulaire[]>([]);
  protected readonly loading = signal(true);

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.portalTitulaireService.list().subscribe({
      next: (titulaires) => {
        this.titulaires.set(titulaires);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.notifications.error('Impossible de charger vos titulaires.');
      },
    });
  }
}
