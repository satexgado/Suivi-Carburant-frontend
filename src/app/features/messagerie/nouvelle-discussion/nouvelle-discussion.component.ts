import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { debounceTime, switchMap } from 'rxjs/operators';
import { ModalShellComponent } from '../../../shared/ui/modal-shell/modal-shell.component';
import { Carte, ConversationListItem, Personne } from '../../../core/models/messagerie.model';
import { MessagerieService } from '../../../core/services/messagerie.service';
import { ElementPickerComponent } from '../element-picker/element-picker.component';
import { couleurAvatar } from '../messagerie.util';

type Mode = 'personne' | 'equipe' | 'sujet';

/** « Nouvelle discussion »: a person, a team the signed-in person is in, or an element. A discussion that already exists is joined, not duplicated (the server dedupes). */
@Component({
  selector: 'app-nouvelle-discussion',
  imports: [FormsModule, ModalShellComponent, ElementPickerComponent],
  templateUrl: './nouvelle-discussion.component.html',
  styleUrl: './nouvelle-discussion.component.scss',
})
export class NouvelleDiscussionComponent implements OnInit {
  private readonly service = inject(MessagerieService);
  private readonly destroyRef = inject(DestroyRef);

  readonly open = input(false);
  /** The signed-in person's team discussions (they exist already: starting one is opening it). */
  readonly equipes = input<ConversationListItem[]>([]);

  readonly closed = output<void>();
  readonly opened = output<number>();

  protected readonly mode = signal<Mode>('personne');
  /** « About an element » needs at least one module this account may open (a request, a piece, a vehicle…). */
  protected readonly sujetPossible = computed(() => (this.service.typesElements()?.length ?? 1) > 0);
  protected readonly q = signal('');
  protected readonly personnes = signal<Personne[]>([]);
  protected readonly personne = signal<Personne | null>(null);
  protected readonly equipe = signal<number | null>(null);
  protected readonly element = signal<Carte | null>(null);
  protected readonly corps = signal('');
  protected readonly envoi = signal(false);
  protected readonly erreur = signal<string | null>(null);
  protected readonly recherche$ = new Subject<string>();
  protected readonly couleur = couleurAvatar;

  protected readonly pret = computed(() => {
    if (this.envoi()) return false;
    if (this.mode() === 'personne') return this.personne() !== null;
    if (this.mode() === 'equipe') return this.equipe() !== null;
    return this.element() !== null;
  });

  ngOnInit(): void {
    this.service.chargerTypesElements();
    this.recherche$
      .pipe(
        debounceTime(250),
        switchMap((q) => this.service.personnes(q)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({ next: (r) => this.personnes.set(r.personnes), error: () => {} });
    this.service.personnes('').subscribe({ next: (r) => this.personnes.set(r.personnes), error: () => {} });
  }

  protected choisirMode(m: Mode): void {
    this.mode.set(m);
    this.erreur.set(null);
  }

  protected demarrer(): void {
    if (!this.pret()) return;
    const corps = this.corps().trim() || undefined;
    this.erreur.set(null);
    if (this.mode() === 'equipe') {
      this.opened.emit(this.equipe()!);
      return;
    }
    this.envoi.set(true);
    const payload =
      this.mode() === 'personne'
        ? { type: 'personne' as const, userId: this.personne()!.id, corps }
        : { type: 'sujet' as const, sujetType: this.element()!.type, sujetId: this.element()!.id, corps };
    this.service.ouvrir(payload).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.reinitialiser();
        this.opened.emit(r.id);
      },
      error: () => {
        this.envoi.set(false);
        this.erreur.set('La discussion n’a pas pu être ouverte. Réessayez dans un instant.');
      },
    });
  }

  protected fermer(): void {
    this.reinitialiser();
    this.closed.emit();
  }

  private reinitialiser(): void {
    this.personne.set(null);
    this.equipe.set(null);
    this.element.set(null);
    this.corps.set('');
    this.q.set('');
  }
}
