import { Component, computed, input, model } from '@angular/core';
import { DsFilterPillComponent } from '../../../design-system/ui/ds-filter-pill/ds-filter-pill.component';
import { FR_MONTHS, PERIOD_PRESETS, PeriodKey, PeriodSelection, localIso, resolvePeriod } from '../../../core/utils/period.util';

/**
 * The period filter of the screens that work on a range of days (Finances, Export ravitaillement): the presets, a precise
 * month — the year first, then the month, since a month only makes sense within a year — and two free dates, in one pill.
 * The screen owns the value (`[(selection)]`) and reads the dates it stands for with resolvePeriod().
 */
@Component({
  selector: 'app-period-pill',
  standalone: true,
  imports: [DsFilterPillComponent],
  templateUrl: './period-pill.component.html',
  styleUrl: './period-pill.component.scss',
})
export class PeriodPillComponent {
  readonly selection = model.required<PeriodSelection>();
  /** Prefix of the ids of the fields (« finances » → #finances-year), so two screens never share one and tests can address them. */
  readonly idPrefix = input('period');

  protected readonly presets = PERIOD_PRESETS;
  protected readonly years = [new Date().getFullYear(), new Date().getFullYear() - 1];
  protected readonly today = localIso(new Date());

  protected readonly resolved = computed(() => resolvePeriod(this.selection()));
  protected readonly periodKey = computed<PeriodKey>(() => this.selection().key);
  private readonly isCustom = computed(() => this.selection().key === 'custom');

  /** The year of a precise month / whole year; empty (« Année » placeholder) for every other period, so the selector never suggests a year that is not applied. */
  protected readonly yearValue = computed(() => (this.selection().key === 'ym' ? String(this.selection().year ?? new Date().getFullYear()) : ''));
  protected readonly monthValue = computed(() => (this.selection().key === 'ym' && this.selection().month !== null && this.selection().month !== undefined ? String(this.selection().month) : ''));
  protected readonly monthOptions = computed(() => {
    const year = Number(this.yearValue()) || new Date().getFullYear();
    const last = year === new Date().getFullYear() ? new Date().getMonth() : 11;

    return FR_MONTHS.slice(0, last + 1).map((label, value) => ({ value: String(value), label: label.charAt(0).toUpperCase() + label.slice(1) }));
  });
  protected readonly fromValue = computed(() => (this.isCustom() ? (this.selection().from ?? '') : (this.resolved().from ?? '')));
  protected readonly toValue = computed(() => (this.isCustom() ? (this.selection().to ?? '') : this.selection().key === 'all' ? '' : this.resolved().to));

  protected setPreset(key: PeriodKey, pill: { close(): void }): void {
    this.selection.set({ key });
    pill.close();
  }

  protected setYear(value: string): void {
    // « Année » (the empty choice): no year, hence no month either — back to the whole history.
    if (value === '') {
      this.selection.set({ key: 'all' });
      return;
    }

    const year = Number(value);
    const month = this.selection().key === 'ym' ? this.selection().month : null;
    // A month of the current year that is still to come does not exist yet: fall back to the whole year.
    const valid = month !== null && month !== undefined && (year < new Date().getFullYear() || month <= new Date().getMonth());
    this.selection.set({ key: 'ym', year, month: valid ? month : null });
  }

  protected setMonth(value: string): void {
    this.selection.set({ key: 'ym', year: Number(this.yearValue()), month: value === '' ? null : Number(value) });
  }

  protected setFrom(value: string): void {
    this.selection.set({ key: 'custom', from: value, to: this.toValue() });
  }

  protected setTo(value: string): void {
    this.selection.set({ key: 'custom', from: this.fromValue(), to: value });
  }
}
