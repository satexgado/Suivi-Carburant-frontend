import { Component, computed, input, output, signal } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { DemandeCarburant } from '../../../../../core/models/ravitaillement/demande-carburant.model';
import { DemandeNavState } from '../../../../../core/models/ravitaillement/demande-nav-state.model';
import { FcfaPipe } from '../../../../../shared';
import { PreviewDrawerComponent } from '../../../../../shared/ui/preview-drawer/preview-drawer.component';
import { ValidationFolderComponent } from '../../validation-folder/validation-folder.component';
import { orderByGravity, severityRank, topAnomaly } from '../validation-order.util';

type GroupKey = 'verifier' | 'sans';

const PAGE = 8;

/**
 * « Simple » layout of the Validation screen — the default one: two short lists, « À vérifier » (one sentence says what
 * is wrong, Voir / Rejeter / Valider) and « Sans problème » (plate, driver, amount, « Tout valider »). Nothing else is
 * shown; « Voir » opens the whole dossier in a drawer. Presentational: data, selection and every decision stay in
 * ValidationComponent (undo window, confirmation, cooldown…).
 */
@Component({
  selector: 'app-validation-simple-view',
  imports: [DatePipe, NgTemplateOutlet, FcfaPipe, PreviewDrawerComponent, ValidationFolderComponent],
  templateUrl: './validation-simple-view.component.html',
  styleUrl: './validation-simple-view.component.scss',
})
export class ValidationSimpleViewComponent {
  /** The whole queue (already ordered by gravity — see orderByGravity). */
  readonly rows = input.required<DemandeCarburant[]>();
  /** The demande whose drawer is open. */
  readonly selectedId = input<number | null>(null);
  /** show() of the selected demande (previous reading, author…). */
  readonly detail = input<DemandeCarburant | null>(null);
  readonly readyCount = input(0);
  /** Server total of the ready demandes' montant — « Tout valider · 214 500 FCFA ». */
  readonly readyTotal = input<number | null>(null);
  readonly processingId = input<number | null>(null);
  readonly search = input('');
  readonly fullState = input<DemandeNavState>({ from: 'validation', label: 'Validation' });
  readonly photoCompteurUrl = input<string | null>(null);
  readonly photoFactureUrl = input<string | null>(null);
  readonly photoCompteurLoading = input(false);
  readonly photoFactureLoading = input(false);
  readonly dynamicDocumentUrls = input<Map<number, string>>(new Map());

  /** « Voir » (or a click on a ready row): open the drawer on this demande. */
  readonly view = output<DemandeCarburant>();
  readonly closeDrawer = output<void>();
  readonly approve = output<{ row: DemandeCarburant }>();
  readonly reject = output<DemandeCarburant>();
  readonly validateReady = output<void>();
  readonly searchChange = output<string>();
  readonly enlarge = output<{ url: string; alt: string }>();
  /** The price was corrected or a record linked inside the drawer: the host re-reads the demande. */
  readonly changed = output<void>();

  private readonly limits = signal<Record<GroupKey, number>>({ verifier: PAGE, sans: PAGE });
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly verifier = computed(() => orderByGravity(this.rows().filter((r) => severityRank(r) < 2)));
  protected readonly sans = computed(() => this.rows().filter((r) => severityRank(r) === 2));
  protected readonly selectedRow = computed(() => this.rows().find((r) => r.id === this.selectedId()) ?? null);

  protected readonly visibleVerifier = computed(() => this.verifier().slice(0, this.limits().verifier));
  protected readonly visibleSans = computed(() => this.sans().slice(0, this.limits().sans));
  protected readonly hiddenVerifier = computed(() => Math.max(0, this.verifier().length - this.limits().verifier));
  protected readonly hiddenSans = computed(() => Math.max(0, this.sans().length - this.limits().sans));

  protected readonly sansCount = computed(() => this.readyCount() || this.sans().length);
  protected readonly sansMontant = computed(() => this.readyTotal() ?? this.sans().reduce((sum, r) => sum + r.montant, 0));

  protected readonly topAnomaly = topAnomaly;

  protected showAll(key: GroupKey): void {
    this.limits.update((limits) => ({ ...limits, [key]: Number.MAX_SAFE_INTEGER }));
  }

  protected onSearch(value: string): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.searchChange.emit(value.trim()), 250);
  }
}
