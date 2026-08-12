import { DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TarifBaseService } from '../data/tarif-base.service';
import { TarifSpecifiqueService } from '../data/tarif-specifique.service';
import { ProcessTemplateService } from '../../process-templates/data/process-template.service';
import { TarifBase } from '../../../core/models/tarif/tarif-base.model';
import { TarifSpecifique } from '../../../core/models/tarif/tarif-specifique.model';
import { ProcessTemplate } from '../../../core/models/process-template/process-template.model';
import { formatFcfa } from '../../../core/utils/currency.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsSearchableSelectComponent, SearchableSelectOption } from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';
import { EmptyStateComponent, HelpTooltipComponent, PreviewDrawerComponent } from '../../../shared';
import { ScrollMemoryService } from '../../../core/services/scroll-memory.service';

interface TarifBaseGroup {
  processTemplate: ProcessTemplate;
  tarif: TarifBase | null;
}

interface SpecifiquePreviewKey {
  clientId: number;
  processTemplateId: number;
  clientDisplayName: string;
  processTemplateLabel: string;
}

@Component({
  selector: 'app-tarifs-list',
  imports: [
    RouterLink,
    DatePipe,
    ReactiveFormsModule,
    DsCardComponent,
    DsBadgeComponent,
    DsSearchableSelectComponent,
    HelpTooltipComponent,
    PreviewDrawerComponent,
    EmptyStateComponent,
  ],
  templateUrl: './tarifs-list.component.html',
  styleUrl: './tarifs-list.component.scss',
})
export class TarifsListComponent implements OnInit, OnDestroy {
  private readonly tarifBaseService = inject(TarifBaseService);
  private readonly tarifSpecifiqueService = inject(TarifSpecifiqueService);
  private readonly processTemplateService = inject(ProcessTemplateService);
  private readonly scrollMemory = inject(ScrollMemoryService);
  private static readonly SCROLL_KEY = 'tarifs-list';
  /** True only for the very first loadTarifsSpecifiques() call (from ngOnInit) — later calls
   * (search/filter changes) must not re-trigger a scroll restore. */
  private isInitialLoad = true;

  protected readonly processTemplates = signal<ProcessTemplate[]>([]);

  /** ds-searchable-select options for the "Modèle de processus" list filter — already fully loaded, simple client-side filtering, no suggestions. */
  protected readonly processTemplateOptions = computed<SearchableSelectOption[]>(() =>
    this.processTemplates().map((t) => ({ id: t.id, label: t.label }))
  );

  /** Drives ds-searchable-select via its ControlValueAccessor — this filter isn't part of a real form, just the simplest way to interop with a CVA-based component from a plain template. */
  protected readonly processTemplateFilterControl = new FormControl<number | null>(null);
  /** Only the currently-effective rate per template — `current: true` on the request, not a
   * client-side filter — otherwise this list would keep downloading the full append-only
   * history and eventually stop showing every template as revisions pile up past per_page. */
  protected readonly tarifsBase = signal<TarifBase[]>([]);
  protected readonly tarifsBaseLoading = signal(false);

  /** Only the currently-effective rate per (client, template) pair — same reasoning as tarifsBase. */
  protected readonly tarifsSpecifiques = signal<TarifSpecifique[]>([]);
  protected readonly tarifsSpecifiquesLoading = signal(false);
  protected readonly search = signal('');
  protected readonly processTemplateFilter = signal<number | null>(null);

  protected readonly baseGroups = computed<TarifBaseGroup[]>(() => {
    const byTemplate = this.currentBaseByTemplate();
    return this.processTemplates()
      .filter((template) => template.actif)
      .map((template) => ({ processTemplate: template, tarif: byTemplate.get(template.id) ?? null }));
  });

  private readonly currentBaseByTemplate = computed(() => {
    const map = new Map<number, TarifBase>();
    for (const tarif of this.tarifsBase()) {
      map.set(tarif.processTemplateId, tarif);
    }
    return map;
  });

  /** Specific rates left unrevised since the base rate moved on: the base rate they were set
   * against has since been superseded, so their flat montant may no longer make sense — a purely
   * informational nudge, the specific rate stays valid and in force either way. */
  protected readonly staleSpecifiques = computed(() => {
    const baseByTemplate = this.currentBaseByTemplate();
    const result = new Map<number, TarifBase>();
    for (const tarif of this.tarifsSpecifiques()) {
      const base = baseByTemplate.get(tarif.processTemplateId);
      if (base && base.dateEffet > tarif.dateEffet) {
        result.set(tarif.id, base);
      }
    }
    return result;
  });

  protected readonly formatFcfa = formatFcfa;

  protected readonly previewBaseTemplate = signal<ProcessTemplate | null>(null);
  protected readonly previewBaseHistory = signal<TarifBase[]>([]);
  protected readonly previewBaseLoading = signal(false);

  protected readonly previewSpecifique = signal<SpecifiquePreviewKey | null>(null);
  protected readonly previewSpecifiqueHistory = signal<TarifSpecifique[]>([]);
  protected readonly previewSpecifiqueLoading = signal(false);

  /** Anchoring reference point — flags only the single top entry actually rendered in
   * baseGroups() (active templates only, already sorted by usage), and only when it has
   * genuinely been used at least once. */
  protected isMostUsedTemplate(template: ProcessTemplate): boolean {
    const top = this.baseGroups()[0]?.processTemplate;
    return !!top && top.id === template.id && (top.dossiersCount ?? 0) > 0;
  }

  ngOnInit(): void {
    this.processTemplateService.listSortedByUsage({ per_page: 100 }).subscribe((templates) => this.processTemplates.set(templates));
    this.loadTarifsBase();
    this.loadTarifsSpecifiques();

    this.processTemplateFilterControl.valueChanges.subscribe((id) => {
      this.processTemplateFilter.set(id);
      this.loadTarifsSpecifiques();
    });
  }

  /** Bloc I — remembers scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(TarifsListComponent.SCROLL_KEY, window.scrollY);
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.loadTarifsSpecifiques();
  }

  protected openBaseHistory(template: ProcessTemplate): void {
    this.previewBaseTemplate.set(template);
    this.previewBaseLoading.set(true);
    this.tarifBaseService.list({ process_template_id: template.id, per_page: 100 }).subscribe({
      next: (response) => {
        this.previewBaseHistory.set(response.data);
        this.previewBaseLoading.set(false);
      },
      error: () => {
        this.previewBaseLoading.set(false);
        this.previewBaseTemplate.set(null);
      },
    });
  }

  protected closeBaseHistory(): void {
    this.previewBaseTemplate.set(null);
  }

  protected openSpecifiqueHistory(tarif: TarifSpecifique): void {
    this.previewSpecifique.set({
      clientId: tarif.clientId,
      processTemplateId: tarif.processTemplateId,
      clientDisplayName: tarif.clientDisplayName ?? '',
      processTemplateLabel: tarif.processTemplateLabel ?? '',
    });
    this.previewSpecifiqueLoading.set(true);
    this.tarifSpecifiqueService
      .list({ client_id: tarif.clientId, process_template_id: tarif.processTemplateId, per_page: 100 })
      .subscribe({
        next: (response) => {
          this.previewSpecifiqueHistory.set(response.data);
          this.previewSpecifiqueLoading.set(false);
        },
        error: () => {
          this.previewSpecifiqueLoading.set(false);
          this.previewSpecifique.set(null);
        },
      });
  }

  protected closeSpecifiqueHistory(): void {
    this.previewSpecifique.set(null);
  }

  private loadTarifsBase(): void {
    this.tarifsBaseLoading.set(true);
    this.tarifBaseService.list({ current: true, per_page: 200 }).subscribe({
      next: (response) => {
        this.tarifsBase.set(response.data);
        this.tarifsBaseLoading.set(false);
      },
      error: () => this.tarifsBaseLoading.set(false),
    });
  }

  private loadTarifsSpecifiques(): void {
    this.tarifsSpecifiquesLoading.set(true);
    this.tarifSpecifiqueService
      .list({
        current: true,
        per_page: 100,
        search: this.search() || undefined,
        process_template_id: this.processTemplateFilter() ?? undefined,
      })
      .subscribe({
        next: (response) => {
          this.tarifsSpecifiques.set(response.data);
          this.tarifsSpecifiquesLoading.set(false);
          if (this.isInitialLoad) {
            this.isInitialLoad = false;
            const savedScrollTop = this.scrollMemory.restore(TarifsListComponent.SCROLL_KEY);
            if (savedScrollTop !== null) {
              setTimeout(() => window.scrollTo({ top: savedScrollTop }));
            }
          }
        },
        error: () => this.tarifsSpecifiquesLoading.set(false),
      });
  }
}
