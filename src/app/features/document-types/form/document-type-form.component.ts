import { UnsavedChangesService } from '../../../core/unsaved/unsaved-changes.service';
import { UnsavedGuardDirective } from '../../../core/unsaved/unsaved-guard.directive';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ReactiveFormsModule, Validators, NonNullableFormBuilder } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DocumentTypeService } from '../data/document-type.service';
import { NotificationService } from '../../../core/services/notification.service';
import { DocumentType } from '../../../core/models/document-type/document-type.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsCheckboxGroupComponent } from '../../../design-system/ui/ds-checkbox-group/ds-checkbox-group.component';
import { DOCUMENT_EXTENSION_GROUPS } from '../../../core/config/document-extension-groups';
import { vibrateTap } from '../../../core/utils/haptics.util';

@Component({
  selector: 'app-document-type-form',
  imports: [UnsavedGuardDirective, ReactiveFormsModule, RouterLink, DsCardComponent, DsCheckboxGroupComponent],
  templateUrl: './document-type-form.component.html',
  styleUrl: './document-type-form.component.scss',
})
export class DocumentTypeFormComponent implements OnInit {
  private readonly unsaved = inject(UnsavedChangesService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly documentTypeService = inject(DocumentTypeService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly saving = signal(false);
  protected readonly editingId = signal<number | null>(null);
  /** Type "par défaut" (Photo du compteur, Photo de la facture) — code/libellé figés côté serveur, désactivés ici pour éviter une modification qui serait silencieusement ignorée. */
  protected readonly locked = signal(false);

  protected readonly extensionGroups = DOCUMENT_EXTENSION_GROUPS;

  protected readonly form = this.fb.group({
    code: ['', [Validators.required, Validators.maxLength(50)]],
    label: ['', [Validators.required, Validators.maxLength(255)]],
    description: [''],
    obligatoire: [false],
    extensionsAutorisees: this.fb.control<string[]>([], Validators.required),
    tailleMaxMo: [5, [Validators.required, Validators.min(1)]],
    actif: [true],
  });

  ngOnInit(): void {
    // React to paramMap rather than reading route.snapshot once: Angular reuses
    // this component instance when navigating between :id/edit for different
    // ids (same route config), so a one-time snapshot read would miss the change.
    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('id');

      if (!idParam) {
        this.editingId.set(null);
        this.locked.set(false);
        this.form.reset({ code: '', label: '', description: '', obligatoire: false, extensionsAutorisees: [], tailleMaxMo: 5, actif: true });
        this.form.controls.code.enable();
        this.form.controls.label.enable();

        const dupId = this.route.snapshot.queryParamMap.get('dup');
        if (dupId) {
          this.documentTypeService.get(Number(dupId)).subscribe((documentType) => {
            this.form.patchValue({
              label: documentType.label,
              description: documentType.description ?? '',
              obligatoire: documentType.obligatoire,
              extensionsAutorisees: documentType.extensionsAutorisees,
              tailleMaxMo: documentType.tailleMaxMo,
              actif: documentType.actif,
            });
          });
        }
        return;
      }

      const id = Number(idParam);
      this.editingId.set(id);
      this.documentTypeService.get(id).subscribe((documentType) => this.patchForm(documentType));
    });
  }

  protected invalidFieldsCount(): number {
    return Object.values(this.form.controls).filter((control) => control.invalid).length;
  }

  /** Explicit toggle (rather than relying on native label-click-forwards-to-hidden-checkbox
   * behavior, which is inconsistent) so each switch is reliably clickable anywhere on its surface. */
  protected toggleObligatoire(): void {
    vibrateTap();
    this.form.controls.obligatoire.setValue(!this.form.controls.obligatoire.value);
  }

  protected toggleActif(): void {
    vibrateTap();
    this.form.controls.actif.setValue(!this.form.controls.actif.value);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const payload: Partial<DocumentType> = {
      code: raw.code,
      label: raw.label,
      description: raw.description || undefined,
      obligatoire: raw.obligatoire,
      extensionsAutorisees: raw.extensionsAutorisees,
      tailleMaxMo: raw.tailleMaxMo,
      actif: raw.actif,
    };

    this.saving.set(true);
    const id = this.editingId();
    const request = id ? this.documentTypeService.updateOne(id, payload) : this.documentTypeService.createOne(payload);

    request.subscribe({
      next: () => {
        this.unsaved.markSaved();
        this.notifications.success(id ? 'Type de document modifié.' : 'Type de document créé.');
        this.router.navigate(['/admin/document-types']);
      },
      error: () => this.saving.set(false),
    });
  }

  private patchForm(documentType: DocumentType): void {
    this.locked.set(documentType.verrouille);
    this.form.patchValue({
      code: documentType.code,
      label: documentType.label,
      description: documentType.description ?? '',
      obligatoire: documentType.obligatoire,
      extensionsAutorisees: documentType.extensionsAutorisees,
      tailleMaxMo: documentType.tailleMaxMo,
      actif: documentType.actif,
    });
    if (documentType.verrouille) {
      this.form.controls.code.disable();
      this.form.controls.label.disable();
    }
  }
}
