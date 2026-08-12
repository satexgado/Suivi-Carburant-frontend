import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ClientService } from '../data/client.service';
import { TitulaireService } from '../../vehicles/data/titulaire.service';
import { NotificationService } from '../../../core/services/notification.service';
import { Client, ClientType } from '../../../core/models/client/client.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DraftRecoveryBannerComponent } from '../../../shared';
import { FormDraftHandle, FormDraftService } from '../../../core/services/form-draft.service';

@Component({
  selector: 'app-client-form',
  imports: [ReactiveFormsModule, RouterLink, DsCardComponent, DraftRecoveryBannerComponent],
  templateUrl: './client-form.component.html',
  styleUrl: './client-form.component.scss',
})
export class ClientFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly clientService = inject(ClientService);
  private readonly titulaireService = inject(TitulaireService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formDraftService = inject(FormDraftService);
  private readonly destroyRef = inject(DestroyRef);
  protected draft!: FormDraftHandle;

  protected readonly saving = signal(false);
  protected readonly editingId = signal<number | null>(null);
  /** Set when reached via "Créer un client" from a third-party titulaire (see titulaire-detail) — links the titulaire to the new client on success instead of navigating to /clients. */
  protected readonly fromTitulaireId = signal<number | null>(null);
  protected readonly clientTypes = Object.values(ClientType);
  protected readonly ClientType = ClientType;
  protected readonly isProfessionnel = signal(false);
  /** Concurrent-edit detection — captured on load, sent as If-Unmodified-Since on submit. */
  protected readonly loadedUpdatedAt = signal<string | undefined>(undefined);

  protected readonly form = this.fb.group({
    type: this.fb.control<ClientType | ''>('', Validators.required),
    nom: ['', [Validators.required, Validators.maxLength(255)]],
    prenom: [''],
    nomLegal: [''],
    // En pratique un client a toujours un téléphone, pas forcément un email —
    // voir CreateClientAction::rules() côté backend pour la même inversion.
    email: ['', [Validators.email, Validators.maxLength(191)]],
    telephone: ['', [Validators.required, Validators.maxLength(30)]],
    adresse: [''],
    identifiantLegal: [''],
  });

  ngOnInit(): void {
    this.form.controls.type.valueChanges.subscribe((type) => {
      this.isProfessionnel.set(type === ClientType.Professionnel);
    });

    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('id');

      if (!idParam) {
        this.editingId.set(null);
        this.form.reset({ type: '', nom: '', prenom: '', nomLegal: '', email: '', telephone: '', adresse: '', identifiantLegal: '' });

        const qp = this.route.snapshot.queryParamMap;
        const fromTitulaireId = Number(qp.get('fromTitulaireId')) || null;
        this.fromTitulaireId.set(fromTitulaireId);
        if (fromTitulaireId) {
          this.form.patchValue({
            type: (qp.get('type') as ClientType) || '',
            nom: qp.get('nom') || '',
            prenom: qp.get('prenom') || '',
            nomLegal: qp.get('nomLegal') || '',
            telephone: qp.get('telephone') || '',
            adresse: qp.get('adresse') || '',
          });
        }

        const dupId = Number(qp.get('dup')) || null;
        if (dupId) {
          this.clientService.get(dupId).subscribe((client) => {
            this.form.patchValue({
              type: client.type,
              nom: client.nom,
              prenom: client.prenom ?? '',
              nomLegal: client.nomLegal ?? '',
              adresse: client.adresse ?? '',
              identifiantLegal: client.identifiantLegal ?? '',
            });
          });
        }

        this.draft = this.formDraftService.attach('client-form', this.form, this.destroyRef);
        return;
      }

      const id = Number(idParam);
      this.editingId.set(id);
      this.draft = this.formDraftService.attach(`client-form:edit:${id}`, this.form, this.destroyRef);
      this.clientService.get(id).subscribe((client) => {
        this.patchForm(client);
        this.loadedUpdatedAt.set(client.updatedAt);
      });
    });
  }

  protected invalidFieldsCount(): number {
    return Object.values(this.form.controls).filter((control) => control.invalid).length;
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const payload: Partial<Client> = {
      type: raw.type as ClientType,
      nom: raw.nom,
      prenom: raw.prenom || undefined,
      nomLegal: raw.nomLegal || undefined,
      email: raw.email || undefined,
      telephone: raw.telephone,
      adresse: raw.adresse || undefined,
      identifiantLegal: raw.identifiantLegal || undefined,
    };

    this.saving.set(true);
    const id = this.editingId();
    const request = id ? this.clientService.updateOne(id, payload, this.loadedUpdatedAt()) : this.clientService.createOne(payload);

    request.subscribe({
      next: (client) => {
        this.notifications.success(id ? 'Client modifié.' : 'Client créé.');
        this.draft.clear();

        const titulaireId = this.fromTitulaireId();
        if (!id && titulaireId) {
          this.titulaireService.linkClient(titulaireId, client.id).subscribe({
            next: () => this.router.navigate(['/titulaires', titulaireId]),
            error: () => {
              // The client was created successfully — only the link failed (e.g. a race with
              // another request). Don't strand the user on the form; the link can be retried.
              this.notifications.error("Client créé, mais le rattachement au titulaire a échoué.");
              this.router.navigate(['/titulaires', titulaireId]);
            },
          });
          return;
        }

        this.router.navigate(['/clients']);
      },
      error: () => this.saving.set(false),
    });
  }

  private patchForm(client: Client): void {
    this.form.patchValue({
      type: client.type,
      nom: client.nom,
      prenom: client.prenom ?? '',
      nomLegal: client.nomLegal ?? '',
      email: client.email ?? '',
      telephone: client.telephone,
      adresse: client.adresse ?? '',
      identifiantLegal: client.identifiantLegal ?? '',
    });
  }
}
