import { Component, inject, signal } from '@angular/core';
import { AsyncPipe, NgIf } from '@angular/common';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { ConfirmDialogComponent } from './shared/ui/confirm-dialog/confirm-dialog.component';
import { NotificationStackComponent } from './shared/ui/notification-stack/notification-stack.component';
import { RefreshToastComponent } from './shared/ui/refresh-toast/refresh-toast.component';
import { VehiclePreviewDrawerComponent } from './shared/ui/vehicle-preview-drawer/vehicle-preview-drawer.component';
import { ChauffeurPreviewDrawerComponent } from './shared/ui/chauffeur-preview-drawer/chauffeur-preview-drawer.component';
import { DsCubeLoaderComponent } from './design-system/ui/ds-cube-loader/ds-cube-loader.component';
import { ThemeService } from './core/services/theme.service';
import { AppUpdateService } from './core/services/app-update.service';
import { NotificationService } from './core/services/notification.service';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    NgIf,
    AsyncPipe,
    ConfirmDialogComponent,
    NotificationStackComponent,
    RefreshToastComponent,
    VehiclePreviewDrawerComponent,
    ChauffeurPreviewDrawerComponent,
    DsCubeLoaderComponent,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  // Global overlays (app-confirm-dialog, app-notification-stack) are mounted here as siblings of
  // <router-outlet>, outside any shell's own [attr.data-theme] — without this host binding
  // they always fall back to the light-mode :root tokens regardless of the user's theme
  // preference, since the dark variant in _tokens.scss is scoped to [data-theme="dark"], not :root.
  host: {
    '[attr.data-theme]': 'themeService.theme()',
    '(window:app:file-downloaded)': 'onFileDownloaded($event)',
  },
})
export class App {
  protected readonly title = signal('gestion-activites-frontend');
  protected readonly themeService = inject(ThemeService);
  protected readonly appUpdate = inject(AppUpdateService);
  private readonly notifications = inject(NotificationService);

  protected onFileDownloaded(event: Event): void {
    const name = (event as CustomEvent<string>).detail;
    this.notifications.success(`Fichier téléchargé : ${name}. Retrouvez-le dans les téléchargements de votre navigateur.`);
  }

  constructor(private router: Router) {}

  ngOnInit() {
    this.router.events.subscribe(event => {
      if (event instanceof NavigationStart) {
        this.show();
      }
      else if (event instanceof NavigationEnd ||
               event instanceof NavigationCancel ||
               event instanceof NavigationError) {
        this.hide();
      }
    });
  }

  private loadingSubject = new BehaviorSubject<boolean>(false);
  public loading$ = this.loadingSubject.asObservable();

  show() {
    this.loadingSubject.next(true);
  }

  hide() {
    this.loadingSubject.next(false);
  }
}
