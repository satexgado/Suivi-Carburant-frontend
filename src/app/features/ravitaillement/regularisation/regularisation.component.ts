import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { concatMap, from, tap } from 'rxjs';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { DemandeCarburant } from '../../../core/models/ravitaillement/demande-carburant.model';
import {
  RegularisationAmbiguous,
  RegularisationLink,
  RegularisationPreviewDemande,
  RegularisationProposals,
  RegularisationSure,
} from '../../../core/models/ravitaillement/regularisation.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { EmptyStateComponent, FcfaPipe } from '../../../shared';
import { ModalShellComponent } from '../../../shared/ui/modal-shell/modal-shell.component';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
import { PluralPipe } from '../../../shared/pipes/plural.pipe';
import { DossierUnlinkedComponent } from '../dossier/dossier-unlinked/dossier-unlinked.component';

type DetailState = 'loading' | 'error';
type ProposalsState = 'loading' | 'ready' | 'error';

/** One match on the confirmation screen, with the demandes it would update. */
interface ReviewGroup {
  link: RegularisationLink;
  target: string;
  demandes: RegularisationPreviewDemande[];
}

/** Links sent per request: each one rewrites every demande typed the same way, so a big batch is cut into short, safe requests. */
export const REGULARISATION_CHUNK_SIZE = 20;

const plural = (n: number, word: string): string => `${n} ${word}${n > 1 ? 's' : ''}`;

/**
 * "Demandes à régulariser" (plan Lot 5 §1) — every demande missing a linked vehicle and/or chauffeur.
 *
 * « En un geste » (top of the page): the server looks at every free-text matricule / name still typed on those
 * demandes and proposes the record that clearly matches. The sure matches are listed pre-checked ("À rattacher") and one
 * button links them all (all or nothing, after a confirmation); only the ambiguous values ("À choisir") ask for a pick.
 * Linking a typed value updates every unlinked demande typed the same way.
 *
 * Below, the demandes themselves: a row opens (click / Enter / Space) on the same "Véhicule non lié" / "Chauffeur non
 * lié" cards as the demande's dossier (DossierUnlinkedComponent: fiches proches in one click, search to pick another
 * record, "Créer" with the returnToDemande auto-link) — the linking logic lives there once, not copied here. The
 * "fiches proches" only come with GET /demandes-carburant/{id} (never with the list), so they are fetched when a row is
 * opened, once per demande. The demande's own page stays one click away ("Ouvrir").
 */
@Component({
  selector: 'app-regularisation',
  imports: [PluralPipe, DatePipe, RouterLink, DsCardComponent, DsPaginationComponent, EmptyStateComponent, FcfaPipe, DossierUnlinkedComponent, ModalShellComponent],
  templateUrl: './regularisation.component.html',
  styleUrl: './regularisation.component.scss',
})
export class RegularisationComponent implements OnInit {
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly notifications = inject(NotificationService);
  private readonly badges = inject(RavitaillementBadgeService);
  protected readonly authService = inject(AuthService);
  protected readonly entityPreview = inject(EntityPreviewService);
  protected readonly Permission = Permission;

  protected readonly rows = signal<DemandeCarburant[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);

  /** The row whose cards are open (one at a time — the first one when a page loads). */
  protected readonly expandedId = signal<number | null>(null);
  /** show() payload per demande (carries `suggestions`), fetched on first opening. */
  protected readonly details = signal<Record<number, DemandeCarburant>>({});
  protected readonly detailStates = signal<Record<number, DetailState>>({});

  protected readonly skeletonRows = Array.from({ length: 6 }, (_, i) => i);

  // ---- « En un geste » ----
  protected readonly proposals = signal<RegularisationProposals | null>(null);
  protected readonly proposalsState = signal<ProposalsState>('loading');
  /** Sure matches the user unchecked (`kind:value`) — everything else is checked by default. */
  private readonly unchecked = signal<ReadonlySet<string>>(new Set());
  protected readonly applying = signal(false);
  /** Progress of a batch cut into several requests (« 40 sur 100 »); null when nothing is running. */
  protected readonly progress = signal<{ done: number; total: number } | null>(null);

  protected readonly sure = computed(() => this.proposals()?.sure ?? []);
  protected readonly ambiguous = computed(() => this.proposals()?.ambiguous ?? []);
  protected readonly checked = computed(() => this.sure().filter((s) => !this.unchecked().has(this.keyOf(s))));
  protected readonly checkedDemandes = computed(() => this.checked().reduce((total, s) => total + s.demandeCount, 0));
  protected readonly applyLabel = computed(() => this.labelFor(this.checked().length, this.checkedDemandes()));

  // ---- confirmation: the demandes each match would update ----
  protected readonly review = signal<ReviewGroup[] | null>(null);
  protected readonly reviewLoading = signal(false);
  /** Demandes unchecked on the confirmation screen (`groupIndex:demandeId`). */
  private readonly excluded = signal<ReadonlySet<string>>(new Set());
  private readonly kept = computed<RegularisationLink[]>(() =>
    (this.review() ?? [])
      .map((group, i) => ({ ...group.link, demandeIds: group.demandes.filter((d) => !this.excluded().has(`${i}:${d.id}`)).map((d) => d.id) }))
      .filter((link) => link.demandeIds.length > 0),
  );
  protected readonly confirmLabel = computed(() =>
    this.labelFor(
      this.kept().length,
      this.kept().reduce((total, link) => total + (link.demandeIds?.length ?? 0), 0),
    ),
  );
  protected readonly sureSubtitle = computed(() => {
    const parts = [`${plural(this.sure().length, 'correspondance')} ${this.sure().length > 1 ? 'sûres' : 'sûre'}`];
    if (this.ambiguous().length > 0) parts.push(`${this.ambiguous().length} à choisir`);
    return parts.join(', ');
  });

  private page = 1;

  ngOnInit(): void {
    this.load();
    this.loadProposals();
  }

  protected onPageChange(page: number): void {
    this.page = page;
    this.load();
  }

  protected keyOf(item: { kind: string; value: string }): string {
    return `${item.kind}:${item.value}`;
  }

  protected isChecked(item: RegularisationSure): boolean {
    return !this.unchecked().has(this.keyOf(item));
  }

  protected toggleChecked(item: RegularisationSure): void {
    const key = this.keyOf(item);
    this.unchecked.update((set) => {
      const next = new Set(set);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  protected kindLabel(kind: 'vehicle' | 'chauffeur'): string {
    return kind === 'vehicle' ? 'matricule' : 'nom de chauffeur';
  }

  protected demandesLabel(n: number): string {
    return plural(n, 'demande');
  }

  protected loadProposals(): void {
    this.proposalsState.set('loading');
    this.demandeService.regularisationProposals().subscribe({
      next: (proposals) => {
        this.proposals.set(proposals);
        this.proposalsState.set('ready');
      },
      error: () => this.proposalsState.set('error'),
    });
  }

  private labelFor(links: number, demandes: number): string {
    if (links === 0) return 'Rattacher';
    return `Rattacher ${plural(links, 'correspondance')} · ${plural(demandes, 'demande')}`;
  }

  /** The checked sure matches: the demandes they cover are listed first (there is no way to unlink). */
  protected applyChecked(): void {
    this.openReview(this.checked().map((s) => ({ link: { kind: s.kind, value: s.value, targetId: s.target.id }, target: s.target.label })));
  }

  /** A « à choisir » value: the user picked one of its candidates. */
  protected choose(item: RegularisationAmbiguous, candidate: RegularisationAmbiguous['candidates'][number]): void {
    this.openReview([{ link: { kind: item.kind, value: item.value, targetId: candidate.id }, target: candidate.label }]);
  }

  private openReview(matches: Omit<ReviewGroup, 'demandes'>[]): void {
    if (matches.length === 0 || this.applying() || this.reviewLoading()) return;
    this.reviewLoading.set(true);
    this.demandeService.regularisationPreview(matches.map((m) => ({ kind: m.link.kind, value: m.link.value }))).subscribe({
      next: ({ groups }) => {
        this.reviewLoading.set(false);
        this.excluded.set(new Set());
        const review = matches.map((m, i) => ({ ...m, demandes: groups[i]?.demandes ?? [] })).filter((g) => g.demandes.length > 0);
        if (review.length === 0) {
          // Someone else linked them in the meantime.
          this.finishApply({ linkedGroups: 0, updatedDemandes: 0 }, true);
          return;
        }
        this.review.set(review);
      },
      error: () => this.reviewLoading.set(false),
    });
  }

  protected isKept(group: number, demandeId: number): boolean {
    return !this.excluded().has(`${group}:${demandeId}`);
  }

  protected toggleKept(group: number, demandeId: number): void {
    const key = `${group}:${demandeId}`;
    this.excluded.update((set) => {
      const next = new Set(set);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  protected keptCount(): number {
    return this.kept().length;
  }

  protected closeReview(): void {
    this.review.set(null);
  }

  protected confirmReview(): void {
    const links = this.kept();
    if (links.length === 0) return;
    this.review.set(null);
    this.apply(links);
  }

  /**
   * Sends the links in chunks of REGULARISATION_CHUNK_SIZE, one request after the other (each chunk is one
   * server transaction, and the endpoint accepts at most 200 links). Stops at the first chunk that fails: what the
   * earlier chunks linked stays linked, and the screen is refreshed to show exactly that.
   */
  private apply(links: RegularisationLink[]): void {
    const chunks: RegularisationLink[][] = [];
    for (let i = 0; i < links.length; i += REGULARISATION_CHUNK_SIZE) {
      chunks.push(links.slice(i, i + REGULARISATION_CHUNK_SIZE));
    }

    const sum = { linkedGroups: 0, updatedDemandes: 0, sent: 0 };
    this.applying.set(true);
    this.progress.set(chunks.length > 1 ? { done: 0, total: links.length } : null);

    from(chunks)
      .pipe(
        concatMap((chunk) =>
          this.demandeService.applyRegularisation(chunk).pipe(
            tap((result) => {
              sum.linkedGroups += result.linkedGroups;
              sum.updatedDemandes += result.updatedDemandes;
              sum.sent += chunk.length;
              if (chunks.length > 1) this.progress.set({ done: sum.sent, total: links.length });
            }),
          ),
        ),
      )
      .subscribe({
        error: () => this.finishApply(sum, false),
        complete: () => this.finishApply(sum, true),
      });
  }

  private finishApply(sum: { linkedGroups: number; updatedDemandes: number }, completed: boolean): void {
    this.applying.set(false);
    this.progress.set(null);
    this.unchecked.set(new Set());

    if (completed) {
      this.notifications.success(
        sum.updatedDemandes === 0
          ? 'Rien à rattacher : ces demandes sont déjà liées.'
          : `${plural(sum.linkedGroups, 'rattachement')} · ${plural(sum.updatedDemandes, 'demande')} mise${sum.updatedDemandes > 1 ? 's' : ''} à jour.`,
      );
    } else if (sum.linkedGroups > 0) {
      // The failure itself was already toasted by the global interceptor; say what did go through.
      this.notifications.warning(
        `${plural(sum.linkedGroups, 'rattachement')} déjà effectué${sum.linkedGroups > 1 ? 's' : ''} (${plural(sum.updatedDemandes, 'demande')}) avant l'arrêt. Le reste n'a pas été rattaché : relancez.`,
      );
    }

    this.badges.refreshUnlinked();
    this.expandedId.set(null);
    this.page = 1;
    this.load();
    this.loadProposals();
  }

  /** Same gates as the cards themselves (DossierUnlinkedComponent.visible): nothing to open without one of them. */
  protected canRegularise(demande: DemandeCarburant): boolean {
    return (
      (!demande.vehicleId && this.authService.hasPermission(Permission.VehiclesWrite)) ||
      (!demande.chauffeurId && this.authService.hasPermission(Permission.ChauffeursManage))
    );
  }

  protected toggle(demande: DemandeCarburant): void {
    if (!this.canRegularise(demande)) return;
    if (this.expandedId() === demande.id) {
      this.expandedId.set(null);
      return;
    }
    this.expandedId.set(demande.id);
    this.ensureDetail(demande);
  }

  protected retryDetail(demande: DemandeCarburant): void {
    this.fetchDetail(demande.id);
  }

  /** A card linked its record: re-read the demande — fully linked leaves the list, half linked keeps the other card. */
  protected onLinked(demande: DemandeCarburant): void {
    // The proposals depend on what is still unlinked.
    this.loadProposals();
    this.demandeService.get(demande.id).subscribe({
      next: (updated) => {
        if (updated.vehicleId && updated.chauffeurId) {
          this.expandedId.set(null);
          this.load();
          return;
        }
        this.details.update((d) => ({ ...d, [updated.id]: updated }));
        this.rows.update((rows) => rows.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
      },
      error: () => this.load(),
    });
  }

  private ensureDetail(demande: DemandeCarburant): void {
    if (this.details()[demande.id] || this.detailStates()[demande.id] === 'loading') return;
    this.fetchDetail(demande.id);
  }

  private fetchDetail(id: number): void {
    this.detailStates.update((s) => ({ ...s, [id]: 'loading' }));
    this.demandeService.get(id).subscribe({
      next: (detail) => {
        this.details.update((d) => ({ ...d, [id]: detail }));
        this.detailStates.update((s) => {
          const { [id]: _done, ...rest } = s;
          return rest;
        });
      },
      error: () => this.detailStates.update((s) => ({ ...s, [id]: 'error' })),
    });
  }

  private load(): void {
    this.loading.set(true);
    this.demandeService.list({ non_lie: true, page: this.page, per_page: 15 }).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.details.set({});
        this.detailStates.set({});
        this.loading.set(false);
        // Last page emptied by the links just made: step back instead of showing "Rien à régulariser" over earlier pages.
        if (response.data.length === 0 && this.page > 1) {
          this.page -= 1;
          this.load();
          return;
        }
        const first = response.data[0];
        this.expandedId.set(first && this.canRegularise(first) ? first.id : null);
        if (first && this.canRegularise(first)) this.ensureDetail(first);
      },
      error: () => this.loading.set(false),
    });
  }
}
