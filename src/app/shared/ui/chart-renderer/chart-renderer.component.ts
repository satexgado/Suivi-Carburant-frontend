import { Component, DestroyRef, ElementRef, HostListener, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import type { Chart } from 'chart.js';
import { CHART_TYPE_ICONS, CHART_TYPE_LABELS, ChartSeries, ChartType } from '../../../core/models/common/chart.model';
import { NotificationService } from '../../../core/services/notification.service';
import { ThemeService } from '../../../core/services/theme.service';
import { formatQuantity } from '../../../core/utils/number-format.util';
import { ChartSummaryComponent } from '../chart-summary/chart-summary.component';

/**
 * Rendering half of the generic chart-builder module (ported from the
 * legacy `design/analyse-entrant` "courrier entrant" dashboard's
 * BarComponent). Purely presentational — receives already-aggregated series
 * via input, does its own HTTP nowhere. Uses signal `viewChild()` (not the
 * `@ViewChild` decorator otherwise used in this codebase) specifically
 * because the effect below needs to reactively re-run once the canvas
 * element becomes available after the view initializes — a decorator-based
 * ViewChild wouldn't retrigger the effect on that transition.
 */
@Component({
  selector: 'app-chart-renderer',
  imports: [ChartSummaryComponent],
  templateUrl: './chart-renderer.component.html',
  styleUrl: './chart-renderer.component.scss',
})
export class ChartRendererComponent {
  private readonly notifications = inject(NotificationService);
  private readonly elementRef = inject(ElementRef);
  private readonly themeService = inject(ThemeService);

  series = input<ChartSeries[]>([]);
  chartType = input<ChartType>('bar');
  availableTypes = input<ChartType[]>(['bar', 'line', 'scatter']);
  loading = input(false);
  downloadFilename = input('graphique');
  title = input<string | null>(null);
  subtitle = input<string | null>(null);
  /** Dashboard-embedded mode (see DashboardReportWidgetComponent) — hides the "Afficher en"/télécharger/imprimer toolbar and shrinks the canvas, since the widget has no room for it and no export/print use case there. */
  compact = input(false);

  /**
   * Quick visual override so the user can flip bar/line/scatter from the
   * result view without a new network call. Null means "no override yet" —
   * each series keeps rendering with its own configured `s.type`, exactly as
   * before. Once set, it forces every series to the same type; it resets to
   * null whenever new series arrive so a fresh result always starts from the
   * configured defaults.
   */
  protected readonly localChartType = signal<ChartType | null>(null);

  /** Drives the "Afficher en" dropdown's active state — the override once set, otherwise the configured default. */
  protected readonly effectiveType = computed(() => this.localChartType() ?? this.chartType());

  /** "Afficher en" dropdown open state — same popover pattern as export-menu.component.ts. */
  protected readonly typeMenuOpen = signal(false);

  /** What the values measure (« FCFA », « L », « jours »): on the axis and in the tooltips, so a bar is never an unexplained number. */
  protected readonly unit = computed(() => this.series()[0]?.unit ?? '');

  /** The chart is a picture to a screen reader: its name says what it shows and how many series it holds. */
  protected readonly canvasLabel = computed(() => {
    const count = this.series().length;
    const parts = [this.title() ?? 'Graphique', this.subtitle() || `${count} série${count > 1 ? 's' : ''}`];
    const label = parts.join(' — ');
    return this.unit() && !label.includes(this.unit()) ? `${label} (en ${this.unit()})` : label;
  });

  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  private chart: Chart | null = null;
  /** Bumped at every redraw: a library that arrives late must not draw over a newer request. */
  private drawToken = 0;

  constructor() {
    /**
     * The print stylesheet hides the params panel, widening the chart's
     * container — but Chart.js only redraws on a ResizeObserver tick or an
     * explicit resize() call, neither of which reliably fires just from an
     * @media print rule flipping in some browsers. Forcing a resize right
     * before/after print keeps the canvas filling its (now full-width) box
     * instead of printing at its old, narrower on-screen size.
     */
    const resizeChart = () => this.chart?.resize();
    window.addEventListener('beforeprint', resizeChart);
    window.addEventListener('afterprint', resizeChart);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('beforeprint', resizeChart);
      window.removeEventListener('afterprint', resizeChart);
      this.drawToken++; // a library still loading must not draw on a removed canvas
      this.chart?.destroy();
    });

    effect(() => {
      this.series();
      this.localChartType.set(null);
    });

    effect(() => {
      const series = this.series();
      const defaultType = this.chartType();
      const override = this.localChartType();
      const canvasRef = this.canvasRef();
      this.themeService.theme(); // re-render with the right tick/grid colors when the theme toggles
      if (!canvasRef) {
        return;
      }

      const labels = this.buildLabels(series);
      const { textColor, gridColor } = this.themeColors(canvasRef.nativeElement);
      const unit = this.unit();

      // Deferred to the next frame (audit finding, confirmed live via a diagnostic read):
      // at the exact synchronous moment this effect runs, Angular hasn't necessarily flushed
      // this render pass' [class.chart-renderer__canvas-wrap--compact] binding to the DOM's
      // classList yet — compact() already reads true, but the wrap's actual className/height
      // can still be the non-compact default for one more tick. Chart.js's responsive sizing
      // measures the container synchronously at construction and, unlike resize(), never
      // re-measures once locked in (also confirmed live — calling resize() afterwards did
      // nothing), so a widget mounting in compact mode could get permanently stuck at the
      // non-compact 360px height. Waiting a frame guarantees the class — and the correct
      // 160px compact height — has landed first.
      const token = ++this.drawToken;
      // chart.js (≈ 80 kB compressed) is loaded the first time a chart is drawn, not with every screen that imports this component.
      Promise.all([import('chart.js/auto'), new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))]).then(([{ default: Chart }]) => {
        if (token !== this.drawToken) return;
        this.chart?.destroy();
        // destroy() leaves the canvas' own inline width/height (from the previous instance's
        // measurement) in place — Chart.js's next construction treats an already-sized canvas
        // as explicitly sized and skips remeasuring the container. Clearing it forces the new
        // instance to measure fresh, same as its very first-ever construction.
        canvasRef.nativeElement.removeAttribute('style');
        this.chart = new Chart(canvasRef.nativeElement, {
          type: override ?? defaultType,
          data: {
            labels,
            datasets: series.map((s) => ({
              label: s.label,
              type: override ?? s.type,
              data: labels.map((l) => s.points.find((p) => p.label === l)?.value ?? 0),
              backgroundColor: s.color,
              borderColor: s.color,
              fill: false,
            })),
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: { ticks: { color: textColor }, grid: { color: gridColor } },
              y: {
                min: 0,
                ticks: { color: textColor, callback: (value) => formatQuantity(Number(value)) },
                grid: { color: gridColor },
                title: { display: !!unit && !this.compact(), text: unit, color: textColor },
              },
            },
            plugins: {
              legend: { display: false },
              tooltip: { callbacks: { label: (item) => `${item.dataset.label ? item.dataset.label + ' : ' : ''}${formatQuantity(Number(item.parsed.y), unit)}` } },
            },
          },
        });
      });
    });
  }

  protected toggleTypeMenu(): void {
    this.typeMenuOpen.set(!this.typeMenuOpen());
  }

  protected setChartType(type: ChartType): void {
    this.localChartType.set(type);
    this.typeMenuOpen.set(false);
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.typeMenuOpen() && !this.elementRef.nativeElement.contains(event.target)) {
      this.typeMenuOpen.set(false);
    }
  }

  protected print(): void {
    window.print();
  }

  protected chartTypeLabel(type: ChartType): string {
    return CHART_TYPE_LABELS[type] ?? type;
  }

  protected chartTypeIcon(type: ChartType): string {
    return CHART_TYPE_ICONS[type] ?? '';
  }

  protected download(): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) {
      return;
    }
    import('html2canvas').then(({ default: html2canvas }) => html2canvas(canvas)).then((rendered) => {
      rendered.toBlob((blob) => {
        if (!blob) {
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${this.downloadFilename()}.png`;
        link.click();
        URL.revokeObjectURL(url);
        this.notifications.success('Image téléchargée.');
      }, 'image/png');
    });
  }

  /** Public so a sibling projected into [chart-actions] (see export-menu) can embed the on-screen chart in a PDF export — same html2canvas capture as download(), but returning a data URI instead of triggering a file download. */
  captureImage(): Promise<string | null> {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) {
      return Promise.resolve(null);
    }
    return import('html2canvas').then(({ default: html2canvas }) => html2canvas(canvas)).then((rendered) => rendered.toDataURL('image/png'));
  }

  /** Chart.js has no notion of our CSS custom properties, so axis ticks/gridlines default to a mid-gray tuned for a white canvas — reading the live computed token values keeps them legible once the surface flips dark. */
  private themeColors(canvas: HTMLCanvasElement): { textColor: string; gridColor: string } {
    const computed = getComputedStyle(canvas);
    return {
      textColor: computed.getPropertyValue('--color-text-tertiary').trim() || '#8291A3',
      gridColor: computed.getPropertyValue('--color-border').trim() || '#E4E9F0',
    };
  }

  private buildLabels(series: ChartSeries[]): string[] {
    const labels = new Set<string>();
    series.forEach((s) => s.points.forEach((p) => labels.add(p.label)));
    return [...labels];
  }
}
