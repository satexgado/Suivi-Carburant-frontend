import { Component, computed, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { AnomalyType } from '../../../../../core/models/ravitaillement/anomalie.model';
import {
  InsightExpectedRange,
  InsightFill,
  InsightInvoiceEntry,
  InsightItem,
  InsightZoneEntry,
  ValidationInsight,
} from '../../../../../core/models/ravitaillement/validation-insight.model';
import { InsightBarPoint, InsightBarsComponent, InsightBarThreshold } from '../insight-bars/insight-bars.component';

const FR = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const FR_INT = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/**
 * The chart + interpretation of ONE anomaly of a demande, in the Analyse view: consumption bars, distance between
 * pleins, amounts against the plafond, the day's two zones on a timeline, the chauffeur's justificatifs table, or the
 * expected mileage range. Everything comes from GET /demandes-carburant/{id}/insight; the sentence is computed
 * server-side by plain rules.
 */
@Component({
  selector: 'app-validation-insight',
  imports: [DatePipe, InsightBarsComponent],
  templateUrl: './validation-insight.component.html',
  styleUrl: './validation-insight.component.scss',
})
export class ValidationInsightComponent {
  protected readonly AnomalyType = AnomalyType;

  readonly item = input.required<InsightItem>();
  readonly insight = input.required<ValidationInsight>();

  /** Colour of the highlighted (current) bar: red for a haute anomaly, orange otherwise. */
  protected readonly tone = computed<'danger' | 'warning'>(() => (this.item().severite === 'haute' ? 'danger' : 'warning'));

  protected readonly consumptionPoints = computed<InsightBarPoint[]>(() =>
    this.insight().recent.map((p) => ({
      label: this.day(p.date),
      sub: this.shortName(p.chauffeur),
      value: p.consommation,
      display: p.consommation === null ? '—' : FR.format(p.consommation),
      highlight: p.current,
      tone: p.current ? this.tone() : 'neutral',
    })),
  );

  protected readonly consumptionThreshold = computed<InsightBarThreshold | null>(() => {
    const value = this.insight().seuilConsommation;
    return value === null ? null : { value, label: `seuil ${FR.format(value)}` };
  });

  protected readonly distancePoints = computed<InsightBarPoint[]>(() =>
    this.insight().recent.map((p) => ({
      label: FR_INT.format(p.km),
      sub: this.day(p.date),
      value: p.distance,
      display: p.distance === null ? '' : `${p.distance > 0 ? '+' : p.distance < 0 ? '−' : ''}${FR_INT.format(Math.abs(p.distance))}`,
      highlight: p.current,
      tone: p.current ? this.tone() : 'neutral',
    })),
  );

  protected readonly amountPoints = computed<InsightBarPoint[]>(() =>
    this.insight().recent.map((p) => ({
      label: this.day(p.date),
      sub: p.jours === null ? '—' : `${p.jours} j`,
      value: p.montant,
      display: `${FR.format(p.montant / 1000)} k`,
      highlight: p.current,
      tone: p.current ? this.tone() : 'neutral',
    })),
  );

  protected readonly amountThreshold = computed<InsightBarThreshold>(() => ({
    value: this.item().plafond ?? this.insight().plafond,
    label: 'plafond',
    tone: 'danger',
  }));

  protected readonly zones = computed<InsightZoneEntry[]>(() => (this.item().entries ?? []) as InsightZoneEntry[]);

  /** Timeline window 06:00 – 20:00; a dot outside it is pinned to the nearest end. */
  protected zonePosition(entry: InsightZoneEntry): number {
    const minutes = entry.minutes ?? 360;
    return Math.min(100, Math.max(0, ((minutes - 360) / (1200 - 360)) * 100));
  }

  protected readonly zoneSpan = computed(() => {
    const zones = this.zones();
    if (zones.length < 2) return null;
    const start = this.zonePosition(zones[0]);
    const end = this.zonePosition(zones[zones.length - 1]);
    const minutes = this.item().durationMinutes;
    return {
      left: Math.min(start, end),
      width: Math.abs(end - start),
      label: `${minutes !== null && minutes !== undefined ? `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}` : ''} · ${FR_INT.format(this.item().deltaKm ?? 0)} km`,
    };
  });

  protected readonly invoiceEntries = computed<InsightInvoiceEntry[]>(() => (this.item().entries ?? []) as InsightInvoiceEntry[]);

  /** Track of the odometer range: the window is the range plus a margin, positions are percentages of it. */
  protected readonly range = computed(() => {
    const expected = this.item().expected as InsightExpectedRange | null | undefined;
    if (!expected) return null;
    const low = Math.min(expected.lastKm, expected.min, expected.entered);
    const high = Math.max(expected.max, expected.entered);
    const margin = Math.max(20, (high - low) * 0.12);
    const from = low - margin;
    const span = high + margin - from || 1;
    const at = (value: number) => ((value - from) / span) * 100;
    return {
      expected,
      last: at(expected.lastKm),
      min: at(expected.min),
      width: at(expected.max) - at(expected.min),
      entered: at(expected.entered),
    };
  });

  protected fmt(value: number | null | undefined, decimals = 0): string {
    return value === null || value === undefined ? '—' : new Intl.NumberFormat('fr-FR', { maximumFractionDigits: decimals }).format(value);
  }

  private day(iso: string): string {
    const [, month, day] = iso.split('-');
    return `${day}/${month}`;
  }

  /** "Moussa Ndiaye" → "M. Ndiaye". */
  private shortName(name: string): string {
    const parts = name.trim().split(/\s+/);
    return parts.length < 2 ? name : `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
  }
}