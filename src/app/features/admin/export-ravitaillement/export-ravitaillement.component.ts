import { LoadErrorComponent } from '../../../shared/ui/load-error/load-error.component';
import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, filter, of, switchMap, tap } from 'rxjs';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsDropdownMenuComponent } from '../../../design-system/ui/ds-dropdown-menu/ds-dropdown-menu.component';
import { PeriodPillComponent } from '../../../shared/ui/period-pill/period-pill.component';
import { PreviewDrawerComponent } from '../../../shared/ui/preview-drawer/preview-drawer.component';
import { ApiError } from '../../../core/models/common/api-response.model';
import {
  ExportCatalogue,
  ExportCell,
  ExportColumnChoice,
  ExportComputedDefinition,
  ExportFilters,
  ExportOrder,
  ExportPreview,
  ExportPreviewColumn,
  ExportRequest,
  ExportTemplate,
  ExportTemplateId,
  FormulaTestResult,
  SavedExportTemplate,
} from '../../../core/models/ravitaillement/export-ravitaillement.model';
import { ReferenceDataOption } from '../../../core/models/ravitaillement/reference-data.model';
import { NotificationService } from '../../../core/services/notification.service';
import { WorkspaceProfileService } from '../../../core/services/workspace-profile.service';
import { PeriodSelection, localIso, resolvePeriod } from '../../../core/utils/period.util';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { ReferenceDataService } from '../../ravitaillement/data/reference-data.service';
import { FuelExportError } from '../../ravitaillement/data/demande-carburant.service';
import { ExportRavitaillementService } from './data/export-ravitaillement.service';

type Drawer = '' | 'data' | 'cols';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const currentMonth = () => localIso(new Date()).slice(0, 7);

/**
 * « Export ravitaillement »: pick a model (FUEL, Team, Personnalisé), filter the demandes, choose and order the columns, add
 * calculated columns defined by a formula, check the preview, download. The page computes nothing: the preview, the test of a
 * formula and the file all come from the server (same plan, same rows), so what is shown is what is downloaded.
 */
@Component({
  selector: 'app-export-ravitaillement',
  standalone: true,
  imports: [LoadErrorComponent, DsCardComponent, DsDropdownMenuComponent, PeriodPillComponent, PreviewDrawerComponent],
  templateUrl: './export-ravitaillement.component.html',
  styleUrl: './export-ravitaillement.component.scss',
})
export class ExportRavitaillementComponent {
  private readonly service = inject(ExportRavitaillementService);
  private readonly referenceData = inject(ReferenceDataService);
  private readonly notifications = inject(NotificationService);
  private readonly workspaceProfile = inject(WorkspaceProfileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly formulaField = viewChild<ElementRef<HTMLTextAreaElement>>('formulaField');
  private readonly nameField = viewChild<ElementRef<HTMLInputElement>>('nameField');

  protected readonly catalogue = signal<ExportCatalogue | null>(null);
  protected readonly catalogueFailed = signal(false);

  // ---- What the file is made of ----
  protected readonly templateId = signal<ExportTemplateId>('fuel');
  protected readonly columns = signal<ExportColumnChoice[]>([]);
  protected readonly formulas = signal<ExportComputedDefinition[]>([]);

  // ---- Which demandes ----
  protected readonly period = signal<PeriodSelection>({ key: 'all' });
  protected readonly teamMonth = signal(currentMonth());
  protected readonly statut = signal('');
  protected readonly siteId = signal('');
  protected readonly projetId = signal('');
  protected readonly carburant = signal('');
  protected readonly limitOn = signal(false);
  protected readonly limit = signal(50);
  protected readonly order = signal<ExportOrder>('recent');
  protected readonly sites = signal<ReferenceDataOption[]>([]);
  protected readonly projets = signal<ReferenceDataOption[]>([]);
  protected readonly maxMonth = currentMonth();
  protected readonly quickLimits = [10, 50, 100, 500];

  // ---- Preview and download ----
  protected readonly preview = signal<ExportPreview | null>(null);
  protected readonly previewLoading = signal(false);
  protected readonly previewError = signal<string | null>(null);
  protected readonly downloading = signal(false);

  // ---- Mes modèles ----
  protected readonly savedTemplates = this.workspaceProfile.ravitaillementExportTemplates;
  protected readonly savingModel = signal(false);
  protected readonly modelName = signal('');
  protected readonly maxSaved = 30;

  // ---- Drawers and the form of a calculated column ----
  protected readonly drawer = signal<Drawer>('');
  protected readonly adding = signal(false);
  protected readonly editKey = signal<string | null>(null);
  protected readonly formName = signal('');
  protected readonly formFormula = signal('');
  protected readonly formulaTest = signal<FormulaTestResult | null>(null);
  protected readonly testing = signal(false);

  protected readonly template = computed<ExportTemplate | null>(() => this.catalogue()?.templates.find((t) => t.id === this.templateId()) ?? null);
  protected readonly isGrid = computed(() => this.template()?.kind === 'grid');

  /** The columns of the picker with the words to show: the heading of the file, and the formula of a calculated one. */
  protected readonly pickerItems = computed(() => {
    const catalogue = this.catalogue();
    const formulas = new Map(this.formulas().map((f) => [f.key, f]));
    const base = new Map((catalogue?.columns ?? []).map((c) => [c.key, c]));

    return this.columns().map((choice, index) => {
      const formula = formulas.get(choice.key);
      const column = base.get(choice.key);

      return {
        choice,
        index,
        label: formula?.label ?? choice.label ?? column?.label ?? choice.key,
        formula: formula?.formula ?? null,
        description: column?.description ?? '',
      };
    });
  });

  /** What a formula may cite: the numeric columns, the calculated ones (other than the one being edited), the constants. */
  protected readonly referenceChips = computed(() => {
    const catalogue = this.catalogue();
    const editing = this.editKey();
    const labels = [
      ...(catalogue?.columns.filter((c) => c.kind === 'number').map((c) => this.headingOf(c.key, c.label)) ?? []),
      ...this.formulas().filter((f) => f.key !== editing).map((f) => f.label),
      ...(catalogue?.constants.map((c) => c.label) ?? []),
    ];

    return [...new Set(labels)];
  });

  /** The template as shipped — to tell a model that was changed (« modifié »). */
  protected readonly modified = computed(() => {
    const template = this.template();

    return !!template && template.kind === 'list' && JSON.stringify([this.columns(), this.formulas()]) !== JSON.stringify([template.columns, template.computed]);
  });

  protected readonly activeFilterCount = computed(() => [this.statut(), this.siteId(), this.projetId(), this.carburant()].filter((v) => v !== '').length + (this.limitOn() ? 1 : 0));
  protected readonly effectiveLimit = computed(() => Math.max(1, Math.floor(Number(this.limit()) || 1)));
  protected readonly visibleCount = computed(() => this.columns().filter((c) => c.on).length);
  protected readonly periodLabel = computed(() => (this.isGrid() ? this.teamMonthLabel() : resolvePeriod(this.period()).label));

  /** The sentence above the table. */
  protected readonly summary = computed(() => {
    const catalogue = this.catalogue();
    const parts = [this.template()?.label ?? '', this.periodLabel()];
    const named = (options: { value: string; label: string }[], value: string) => options.find((o) => o.value === value)?.label;

    if (this.statut()) {
      parts.push(named(catalogue?.statuts ?? [], this.statut()) ?? this.statut());
    }
    if (this.siteId()) {
      parts.push(this.sites().find((s) => String(s.id) === this.siteId())?.nom ?? '');
    }
    if (this.projetId()) {
      parts.push(this.projets().find((p) => String(p.id) === this.projetId())?.nom ?? '');
    }
    if (this.carburant()) {
      parts.push(named(catalogue?.carburants ?? [], this.carburant()) ?? this.carburant());
    }
    if (!this.isGrid()) {
      parts.push(`${this.visibleCount()} colonne${this.visibleCount() > 1 ? 's' : ''}`);
    }
    const preview = this.preview();
    if (this.limitOn() && preview && !this.isGrid()) {
      parts.push(`${preview.count} lignes (${(catalogue?.orders.find((o) => o.value === this.order())?.label ?? '').toLowerCase()})`);
    }

    return parts.filter((part) => part !== '').join(' · ');
  });

  protected readonly errorList = computed(() => {
    const preview = this.preview();
    const labels = new Map(this.formulas().map((f) => [f.key, f.label]));

    return Object.entries(preview?.errors ?? {}).map(([key, message]) => ({ label: labels.get(key) ?? key, message }));
  });

  /** The request of the preview and the download; null until the catalogue has arrived. */
  protected readonly request = computed<ExportRequest | null>(() => {
    const template = this.template();
    if (!template) {
      return null;
    }

    const filters: ExportFilters = {};
    const resolved = resolvePeriod(this.period());
    if (template.kind === 'list' && this.period().key !== 'all') {
      if (resolved.from) {
        filters.date_from = resolved.from;
      }
      filters.date_to = resolved.to;
    }
    if (this.statut()) {
      filters.statut = this.statut();
    }
    if (this.siteId()) {
      filters.site_id = Number(this.siteId());
    }
    if (this.projetId()) {
      filters.projet_id = Number(this.projetId());
    }
    if (this.carburant()) {
      filters.type_carburant = this.carburant();
    }

    const [year, month] = this.teamMonth().split('-').map(Number);

    return {
      template: template.id,
      filters,
      limit: this.limitOn() && template.kind === 'list' ? this.effectiveLimit() : null,
      order: this.order(),
      ...(template.kind === 'grid' ? { month, year } : {}),
      columns: this.columns(),
      computed: this.formulas(),
    };
  });

  protected readonly canDownload = computed(() => {
    const preview = this.preview();

    return !!preview && !this.previewLoading() && !this.previewError() && preview.count > 0 && Object.keys(preview.errors).length === 0 && (this.isGrid() || this.visibleCount() > 0);
  });

  protected readonly canSaveColumn = computed(() => !!this.formulaTest()?.ok && this.formName().trim() !== '' && !this.nameTaken());
  protected readonly nameTaken = computed(() => {
    const name = this.formName().trim().toLowerCase();
    const editing = this.editKey();

    return name !== '' && this.pickerItems().some((item) => item.label.toLowerCase() === name && item.choice.key !== editing);
  });

  protected chargerCatalogue(): void {
    this.catalogueFailed.set(false);
    this.service
      .catalogue()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (catalogue) => {
          this.catalogue.set(catalogue);
          this.applyTemplate('fuel', catalogue);
        },
        error: () => this.catalogueFailed.set(true),
      });
  }

  constructor() {
    this.chargerCatalogue();

    this.referenceData
      .get()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.projets.set(data.projets);
          this.sites.set(
            Object.values(data.sitesByRegion)
              .flat()
              .sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
          );
        },
        error: () => {},
      });

    // The preview follows every change (after a short pause while typing); a newer request cancels the one still running.
    toObservable(this.request)
      .pipe(
        filter((request): request is ExportRequest => request !== null),
        tap(() => {
          this.previewLoading.set(true);
        }),
        debounceTime(250),
        switchMap((request) =>
          this.service.preview(request).pipe(
            catchError((error: ApiError) => {
              this.previewError.set(error?.message || "L'aperçu n'a pas pu être calculé.");
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((preview) => {
        this.previewLoading.set(false);
        if (preview) {
          this.previewError.set(null);
          this.preview.set(preview);
        }
      });

    // The test of the formula being written: on the first row of what the page selects, with the server's own parser.
    toObservable(computed(() => (this.adding() && this.formFormula().trim() !== '' ? { key: this.editKey(), label: this.formName().trim() || 'Nouvelle colonne', formula: this.formFormula() } : null)))
      .pipe(
        tap((candidate) => {
          this.testing.set(candidate !== null);
          if (candidate === null) {
            this.formulaTest.set(null);
          }
        }),
        debounceTime(400),
        switchMap((candidate) => {
          const request = this.request();
          if (candidate === null || request === null) {
            return of(null);
          }
          return this.service.formulaTest(request, { ...(candidate.key ? { key: candidate.key } : {}), label: candidate.label, formula: candidate.formula }).pipe(
            catchError((error: ApiError) => of<FormulaTestResult>({ ok: false, message: error?.message || 'Formule impossible à tester.' })),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.testing.set(false);
        this.formulaTest.set(result);
      });
  }

  // ---- Templates ----

  protected selectTemplate(id: ExportTemplateId): void {
    const catalogue = this.catalogue();
    if (catalogue) {
      this.applyTemplate(id, catalogue);
    }
  }

  private applyTemplate(id: ExportTemplateId, catalogue: ExportCatalogue): void {
    const template = catalogue.templates.find((t) => t.id === id);
    if (!template) {
      return;
    }
    this.templateId.set(id);
    this.columns.set(copy(template.columns));
    this.formulas.set(copy(template.computed));
    this.cancelColumn();
    if (template.kind === 'grid' && this.drawer() === 'cols') {
      this.drawer.set('');
    }
  }

  // ---- Mes modèles ----

  protected startSaveModel(): void {
    this.modelName.set('');
    this.savingModel.set(true);
  }

  protected cancelSaveModel(): void {
    this.savingModel.set(false);
  }

  /** Saves what the page holds now — model, columns, formulas, filters, period, limit — under a name (the same name replaces the model). */
  protected saveModel(): void {
    const label = this.modelName().trim();
    const template = this.template();
    if (!label || !template) {
      return;
    }

    const saved: SavedExportTemplate = {
      id: this.savedTemplates().find((m) => m.label.toLowerCase() === label.toLowerCase())?.id ?? `m${Date.now().toString(36)}`,
      label,
      template: template.id,
      columns: copy(this.columns()),
      computed: copy(this.formulas()),
      filters: {
        ...(this.statut() ? { statut: this.statut() } : {}),
        ...(this.siteId() ? { site_id: Number(this.siteId()) } : {}),
        ...(this.projetId() ? { projet_id: Number(this.projetId()) } : {}),
        ...(this.carburant() ? { type_carburant: this.carburant() } : {}),
      },
      period: copy(this.period()),
      limit: this.limitOn() ? this.effectiveLimit() : null,
      order: this.order(),
    };
    const others = this.savedTemplates().filter((m) => m.id !== saved.id);
    if (others.length >= this.maxSaved) {
      this.notifications.error(`Vous pouvez enregistrer ${this.maxSaved} modèles au plus : supprimez-en un d'abord.`);
      return;
    }

    this.workspaceProfile.saveRavitaillementExportTemplates([...others, saved]).subscribe({
      next: () => {
        this.savingModel.set(false);
        this.notifications.success(`Modèle « ${label} » enregistré.`);
      },
      error: (error: ApiError) => this.notifications.error(error?.message || "Le modèle n'a pas pu être enregistré."),
    });
  }

  protected applyModel(model: SavedExportTemplate): void {
    const catalogue = this.catalogue();
    if (!catalogue?.templates.some((t) => t.id === model.template)) {
      return;
    }
    this.templateId.set(model.template);
    this.columns.set(copy(model.columns));
    this.formulas.set(copy(model.computed));
    this.period.set(copy(model.period));
    this.statut.set(model.filters.statut ?? '');
    this.siteId.set(model.filters.site_id ? String(model.filters.site_id) : '');
    this.projetId.set(model.filters.projet_id ? String(model.filters.projet_id) : '');
    this.carburant.set(model.filters.type_carburant ?? '');
    this.limitOn.set(model.limit !== null);
    this.limit.set(model.limit ?? 50);
    this.order.set(model.order);
    this.cancelColumn();
    this.savingModel.set(false);
  }

  protected deleteModel(model: SavedExportTemplate): void {
    this.workspaceProfile.saveRavitaillementExportTemplates(this.savedTemplates().filter((m) => m.id !== model.id)).subscribe({
      next: () => this.notifications.success(`Modèle « ${model.label} » supprimé.`),
      error: (error: ApiError) => this.notifications.error(error?.message || "Le modèle n'a pas pu être supprimé."),
    });
  }

  // ---- Data drawer ----

  protected openDrawer(drawer: Drawer): void {
    this.drawer.set(drawer);
  }

  protected closeDrawer(): void {
    this.drawer.set('');
    this.cancelColumn();
  }

  protected clearFilters(): void {
    this.statut.set('');
    this.siteId.set('');
    this.projetId.set('');
    this.carburant.set('');
    this.limitOn.set(false);
  }

  protected setLimit(value: string | number): void {
    this.limit.set(Math.max(1, Math.floor(Number(value) || 1)));
  }

  // ---- Columns drawer ----

  protected toggleColumn(index: number): void {
    this.columns.update((columns) => columns.map((column, i) => (i === index ? { ...column, on: !column.on } : column)));
  }

  protected moveColumn(index: number, delta: number): void {
    this.columns.update((columns) => {
      const target = index + delta;
      if (target < 0 || target >= columns.length) {
        return columns;
      }
      const next = [...columns];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  protected removeFormula(key: string): void {
    this.columns.update((columns) => columns.filter((column) => column.key !== key));
    this.formulas.update((formulas) => formulas.filter((formula) => formula.key !== key));
    this.cancelColumn();
  }

  protected startAdd(): void {
    this.editKey.set(null);
    this.formName.set('');
    this.formFormula.set('');
    this.formulaTest.set(null);
    this.adding.set(true);
    this.showForm(false);
  }

  protected startEdit(key: string): void {
    const formula = this.formulas().find((f) => f.key === key);
    if (!formula) {
      return;
    }
    this.editKey.set(key);
    this.formName.set(formula.label);
    this.formFormula.set(formula.formula);
    this.formulaTest.set(null);
    this.testing.set(true); // the formula is already there: its test follows at once
    this.adding.set(true);
    this.showForm(true);
  }

  /** Once the form is drawn: the edited row is brought into the list's frame, and the cursor goes to the field to work on. */
  private showForm(editing: boolean): void {
    afterNextRender(
      () => {
        this.host.nativeElement.querySelector('.col-row--editing')?.scrollIntoView({ block: 'nearest' });
        (editing ? this.formulaField() : this.nameField())?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  protected cancelColumn(): void {
    this.adding.set(false);
    this.editKey.set(null);
    this.formulaTest.set(null);
  }

  protected saveColumn(): void {
    if (!this.canSaveColumn()) {
      return;
    }
    const label = this.formName().trim();
    const formula = this.formFormula().trim();
    const key = this.editKey();

    if (key) {
      this.formulas.update((formulas) => formulas.map((f) => (f.key === key ? { ...f, label, formula } : f)));
    } else {
      const created = `c${Date.now().toString(36)}`;
      this.formulas.update((formulas) => [...formulas, { key: created, label, formula }]);
      this.columns.update((columns) => [...columns, { key: created, on: true }]);
    }
    this.cancelColumn();
  }

  /** Inserts what a chip stands for at the cursor of the formula field. */
  protected insert(text: string): void {
    const field = this.formulaField()?.nativeElement;
    const current = this.formFormula();
    const start = field?.selectionStart ?? current.length;
    const end = field?.selectionEnd ?? current.length;

    this.formFormula.set(current.slice(0, start) + text + current.slice(end));
    queueMicrotask(() => {
      field?.focus();
      field?.setSelectionRange(start + text.length, start + text.length);
    });
  }

  protected chipText(label: string): string {
    return `[${label}]`;
  }

  // ---- Download ----

  protected download(): void {
    const request = this.request();
    if (!request || !this.canDownload() || this.downloading()) {
      return;
    }

    this.downloading.set(true);
    this.service.download(request, this.filenameBase(request)).subscribe({
      next: (file) => {
        downloadBlob(file.blob, file.filename);
        this.downloading.set(false);
        if (file.switchedToCsv) {
          this.notifications.info("Trop de lignes pour Excel : le fichier a été exporté en CSV (il s'ouvre dans Excel, sans les formules).");
        }
      },
      error: (error: unknown) => {
        this.downloading.set(false);
        this.notifications.error(error instanceof FuelExportError ? error.message : error instanceof Error && error.message ? error.message : "L'export a échoué. Réessayez.");
      },
    });
  }

  private filenameBase(request: ExportRequest): string {
    if (request.template === 'team') {
      return `ravitaillement-team-${request.year}-${String(request.month).padStart(2, '0')}`;
    }
    const { date_from: from, date_to: to } = request.filters;

    return `ravitaillement-${request.template}-${from || to ? `${from ?? 'debut'}_${to ?? 'fin'}` : 'tout'}`;
  }

  // ---- Preview table ----

  protected cellText(cell: ExportCell, column: ExportPreviewColumn, grid: boolean): string {
    if (cell === null || cell === '') {
      return '';
    }
    if (column.kind === 'date' && typeof cell === 'string') {
      const [year, month, day] = cell.split('-');
      return `${day}/${month}/${year}`;
    }
    if (typeof cell === 'number') {
      // A grid cell of a day without any spend stays blank, the TOTA column keeps its zeros.
      if (grid && cell === 0 && column.key !== 'tota') {
        return '';
      }
      return cell.toLocaleString('fr-FR', { maximumFractionDigits: 2 }).replace(/[  ]/g, ' ');
    }
    return String(cell);
  }

  protected dateText(iso: string | undefined): string {
    const [year, month, day] = (iso ?? '').split('-');
    return day ? `${day}/${month}/${year}` : '';
  }

  protected valueText(value: number): string {
    return value.toLocaleString('fr-FR', { maximumFractionDigits: 4 }).replace(/[\u202f\u00a0]/g, ' ');
  }

  protected totalText(column: ExportPreviewColumn, preview: ExportPreview): string {
    const total = preview.totals?.[column.key];

    return total === undefined ? '' : total.toLocaleString('fr-FR', { maximumFractionDigits: 2 }).replace(/[  ]/g, ' ');
  }

  protected isLive(column: ExportPreviewColumn, preview: ExportPreview): boolean {
    return column.computed && (preview.liveFormulas ?? []).includes(column.key);
  }

  private headingOf(key: string, fallback: string): string {
    return this.columns().find((c) => c.key === key)?.label ?? fallback;
  }

  private teamMonthLabel(): string {
    const [year, month] = this.teamMonth().split('-').map(Number);
    const name = new Date(year, month - 1, 1).toLocaleDateString('fr-FR', { month: 'long' });

    return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
  }

  protected retry(): void {
    // Any change of the request reloads the preview: a new array with the same content is enough to run it again.
    this.columns.update((columns) => [...columns]);
  }
}
