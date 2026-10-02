import { Pipe, PipeTransform } from '@angular/core';

/**
 * French plural suffix (audit v2, C5) — replaces the "demande(s)" hedge with the real form:
 * `{{ n }} demande{{ n | plural }}`. French treats 0 as singular ("0 demande"), so only
 * counts above 1 take the "s". No irregular plurals exist among the labels this is used for.
 */
@Pipe({ name: 'plural' })
export class PluralPipe implements PipeTransform {
  transform(count: number | null | undefined): string {
    return (count ?? 0) > 1 ? 's' : '';
  }
}
