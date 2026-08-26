import { Pipe, PipeTransform } from '@angular/core';

/**
 * Formats a raw FCFA amount with a thousands separator (e.g. 175000 → "175 000 FCFA"),
 * fixing the audit finding that every montant display in the app interpolated the raw
 * number (saisie/validation/historique/detail/dashboard). No French Intl.NumberFormat
 * locale registration needed app-wide — this is a narrowly-scoped formatter, not a
 * general i18n setup.
 */
@Pipe({ name: 'fcfa' })
export class FcfaPipe implements PipeTransform {
  private readonly formatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

  /** `withSuffix: false` for table columns whose header already says "FCFA". */
  transform(value: number | null | undefined, withSuffix = true): string {
    if (value === null || value === undefined) {
      return '—';
    }
    const formatted = this.formatter.format(value);
    return withSuffix ? `${formatted} FCFA` : formatted;
  }
}
