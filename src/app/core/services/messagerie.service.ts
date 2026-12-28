import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, interval } from 'rxjs';
import { filter } from 'rxjs/operators';
import { SKIP_ERROR_HANDLING } from './http/api-error.util';
import { environment } from '../../../environments/environment';
import {
  Carte,
  ConversationDetail,
  ConversationListItem,
  EtatSujet,
  NouvelleDiscussion,
  OngletMessagerie,
  Personne,
  SujetType,
} from '../models/messagerie.model';

/**
 * Messagerie: every call is open to a signed-in account (the server decides what each person sees).
 * The topbar badge polls like the notification bell (every 30 s, paused while the tab is hidden).
 */
@Injectable({ providedIn: 'root' })
export class MessagerieService {
  private static readonly POLL_INTERVAL_MS = 30_000;

  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/messagerie`;

  /** Unread messages over every discussion that is not muted. */
  readonly nonLus = signal(0);

  refreshNonLus(): void {
    this.http.get<{ count: number }>(`${this.base}/non-lus`).subscribe({ next: (r) => this.nonLus.set(r.count), error: () => {} });
  }

  startPolling(destroyRef: DestroyRef): void {
    interval(MessagerieService.POLL_INTERVAL_MS)
      .pipe(
        filter(() => document.visibilityState === 'visible'),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(() => this.refreshNonLus());
  }

  conversations(onglet: OngletMessagerie, q: string) {
    const params: Record<string, string> = {};
    if (onglet !== 'tout') params['onglet'] = onglet;
    if (q.trim()) params['q'] = q.trim();
    return this.http.get<{ conversations: ConversationListItem[] }>(`${this.base}/conversations`, { params });
  }

  detail(id: number, avant?: number) {
    return this.http.get<ConversationDetail>(`${this.base}/conversations/${id}`, { params: avant ? { avant } : {} });
  }

  ouvrir(payload: NouvelleDiscussion) {
    return this.http.post<{ id: number }>(`${this.base}/conversations`, payload);
  }

  /** « Poser une question » of the help centre: goes to the accounts with full access. The dialog shows a refusal itself. */
  demanderDeLAide(corps: string) {
    return this.http.post<{ id: number }>(`${this.base}/conversations`, { type: 'aide', corps } satisfies NouvelleDiscussion, { headers: { [SKIP_ERROR_HANDLING]: 'true' } });
  }

  envoyer(id: number, corps: string, mentions: number[], cite: { type: SujetType; id: number } | null, fichiers: File[]) {
    const form = new FormData();
    form.append('corps', corps);
    mentions.forEach((m, i) => form.append(`mentions[${i}]`, String(m)));
    if (cite) {
      form.append('cite[type]', cite.type);
      form.append('cite[id]', String(cite.id));
    }
    fichiers.forEach((f, i) => form.append(`fichiers[${i}]`, f));
    return this.http.post<{ id: number }>(`${this.base}/conversations/${id}/messages`, form);
  }

  marquerLu(id: number) {
    return this.http.post<{ ok: boolean }>(`${this.base}/conversations/${id}/lu`, {});
  }

  sourdine(id: number, muet: boolean) {
    return this.http.put<{ muet: boolean }>(`${this.base}/conversations/${id}/sourdine`, { muet });
  }

  personnes(q: string) {
    return this.http.get<{ personnes: Personne[] }>(`${this.base}/personnes`, { params: { q } });
  }

  /** The kinds of element this account may talk about (read once; the others are never offered). */
  readonly typesElements = signal<SujetType[] | null>(null);

  chargerTypesElements(): void {
    if (this.typesElements() !== null) return;
    this.http.get<{ types: SujetType[] }>(`${this.base}/elements/types`).subscribe({ next: (r) => this.typesElements.set(r.types), error: () => {} });
  }

  elements(type: SujetType, q: string) {
    return this.http.get<{ elements: Carte[] }>(`${this.base}/elements`, { params: { type, q } });
  }

  sujet(type: SujetType, id: number) {
    return this.http.get<EtatSujet>(`${this.base}/sujet`, { params: { type, id } });
  }

  /** A message attachment, fetched with the session (a bare link would reach the API without it and answer « Unauthenticated »). */
  fichier(messageId: number, fichierId: number): Observable<Blob> {
    return this.http.get(`${this.base}/messages/${messageId}/fichiers/${fichierId}`, { responseType: 'blob' });
  }
}
