import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormArray, FormGroup, FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { DossierService } from '../data/dossier.service';
import { DossierWorkflowService } from '../data/dossier-workflow.service';
import { DocumentTypeService } from '../../document-types/data/document-type.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { Dossier, DossierDocument } from '../../../core/models/dossier/dossier.model';
import { ProcessStep } from '../../../core/models/process-template/process-template.model';
import { DocumentType } from '../../../core/models/document-type/document-type.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';

/** Section key for the inline "add a document slot" affordance — a step's code, or 'general' for étape-agnostic pieces. */
type DocumentSectionKey = string;
const GENERAL_SECTION: DocumentSectionKey = '__general__';

@Component({
  selector: 'app-dossier-edit',
  imports: [ReactiveFormsModule, FormsModule, RouterLink, DsCardComponent, CdkDropList, CdkDrag, CdkDragHandle],
  templateUrl: './dossier-edit.component.html',
  styleUrl: './dossier-edit.component.scss',
})
export class DossierEditComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dossierService = inject(DossierService);
  private readonly workflowService = inject(DossierWorkflowService);
  private readonly documentTypeService = inject(DocumentTypeService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  protected readonly GENERAL_SECTION = GENERAL_SECTION;

  protected readonly dossier = signal<Dossier | null>(null);
  protected readonly documentTypes = signal<Map<number, DocumentType>>(new Map());
  protected readonly loading = signal(true);
  protected readonly savingEtapes = signal(false);
  protected readonly syncing = signal(false);

  protected readonly form = this.fb.group({
    etapes: this.fb.array<FormGroup>([]),
  });

  protected get etapesArray(): FormArray<FormGroup> {
    return this.form.controls.etapes;
  }

  /** Same identity-keyed collapse/advanced-disclosure pattern as process-template-form. */
  protected readonly collapsedSteps = signal<Set<FormGroup>>(new Set());
  protected readonly advancedOpenSteps = signal<Set<FormGroup>>(new Set());

  /** Which section's inline "add a document slot" form is open — a step code, GENERAL_SECTION, or null (closed). */
  protected readonly addingDocumentSection = signal<DocumentSectionKey | null>(null);
  protected readonly newDocumentTypeId = signal<number | null>(null);
  protected readonly newDocumentObligatoire = signal(true);
  protected readonly addingDocument = signal(false);
  protected readonly removingDocumentId = signal<number | null>(null);

  protected readonly usedDocumentTypeIds = computed(() => new Set((this.dossier()?.documents ?? []).map((d) => d.documentTypeId)));
  protected readonly availableDocumentTypes = computed(() =>
    [...this.documentTypes().values()].filter((dt) => !this.usedDocumentTypeIds().has(dt.id))
  );

  ngOnInit(): void {
    this.documentTypeService.list({ per_page: 100 }).subscribe((response) => {
      this.documentTypes.set(new Map(response.data.map((dt) => [dt.id, dt])));
    });

    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      this.load(id);
    });
  }

  private load(id: number): void {
    this.loading.set(true);
    this.dossierService.get(id).subscribe({
      next: (dossier) => {
        this.dossier.set(dossier);
        this.loadEtapesIntoForm(dossier);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  private loadEtapesIntoForm(dossier: Dossier): void {
    this.etapesArray.clear();
    this.collapsedSteps.set(new Set());
    this.advancedOpenSteps.set(new Set());
    [...(dossier.processTemplate?.etapes ?? [])]
      .sort((a, b) => a.ordre - b.ordre)
      .forEach((step) => this.etapesArray.push(this.buildEtapeGroup(step)));
  }

  private buildEtapeGroup(step?: ProcessStep): FormGroup {
    return this.fb.group({
      code: [step?.code ?? '', Validators.required],
      label: [step?.label ?? '', Validators.required],
      description: [step?.description ?? ''],
      delaiJours: this.fb.control<number | null>(step?.delaiJours ?? null),
    });
  }

  protected documentTypeLabel(documentTypeId: number): string {
    return this.documentTypes().get(documentTypeId)?.label ?? `#${documentTypeId}`;
  }

  protected isStepCollapsed(stepGroup: FormGroup): boolean {
    return this.collapsedSteps().has(stepGroup);
  }

  protected toggleStepCollapsed(stepGroup: FormGroup): void {
    const next = new Set(this.collapsedSteps());
    next.has(stepGroup) ? next.delete(stepGroup) : next.add(stepGroup);
    this.collapsedSteps.set(next);
  }

  protected isAdvancedOpen(stepGroup: FormGroup): boolean {
    return this.advancedOpenSteps().has(stepGroup);
  }

  protected toggleAdvanced(stepGroup: FormGroup): void {
    const next = new Set(this.advancedOpenSteps());
    next.has(stepGroup) ? next.delete(stepGroup) : next.add(stepGroup);
    this.advancedOpenSteps.set(next);
  }

  /** The dossier's current étape — its code/removal is protected client-side, mirroring the server-side guard. */
  protected isCurrentEtapeRow(stepGroup: FormGroup): boolean {
    const code = (stepGroup.controls['code'].value as string)?.trim();
    return !!code && code === this.dossier()?.etapeCourante;
  }

  protected addEtape(): void {
    this.etapesArray.push(this.buildEtapeGroup());
  }

  protected removeEtape(index: number): void {
    if (this.isCurrentEtapeRow(this.etapesArray.at(index))) {
      this.notifications.error("Impossible de retirer l'étape courante du dossier.");
      return;
    }
    this.etapesArray.removeAt(index);
  }

  protected moveEtapeUp(index: number): void {
    if (index === 0) return;
    const control = this.etapesArray.at(index);
    this.etapesArray.removeAt(index);
    this.etapesArray.insert(index - 1, control);
  }

  protected moveEtapeDown(index: number): void {
    if (index === this.etapesArray.length - 1) return;
    const control = this.etapesArray.at(index);
    this.etapesArray.removeAt(index);
    this.etapesArray.insert(index + 1, control);
  }

  protected onEtapeDrop(event: CdkDragDrop<FormGroup[]>): void {
    if (event.previousIndex === event.currentIndex) return;
    const control = this.etapesArray.at(event.previousIndex);
    this.etapesArray.removeAt(event.previousIndex);
    this.etapesArray.insert(event.currentIndex, control);
  }

  /** Documents whose etapeCode matches this step's current code — same live-regroup behavior as process-template-form. */
  protected documentsForStep(stepGroup: FormGroup): DossierDocument[] {
    const stepCode = (stepGroup.controls['code'].value as string)?.trim();
    if (!stepCode) return [];
    return (this.dossier()?.documents ?? []).filter((doc) => doc.etapeCode === stepCode);
  }

  protected generalDocuments(): DossierDocument[] {
    const stepCodes = new Set(
      this.etapesArray.controls.map((g) => (g.controls['code'].value as string)?.trim()).filter((c): c is string => !!c)
    );
    return (this.dossier()?.documents ?? []).filter((doc) => !doc.etapeCode || !stepCodes.has(doc.etapeCode));
  }

  protected openAddDocument(section: DocumentSectionKey): void {
    this.addingDocumentSection.set(section);
    this.newDocumentTypeId.set(null);
    this.newDocumentObligatoire.set(true);
  }

  protected cancelAddDocument(): void {
    this.addingDocumentSection.set(null);
  }

  protected confirmAddDocument(etapeCode: string | null): void {
    const dossier = this.dossier();
    const typeId = this.newDocumentTypeId();
    if (!dossier || !typeId) return;

    this.addingDocument.set(true);
    this.workflowService.addDocumentSlot(dossier.id, typeId, this.newDocumentObligatoire(), etapeCode).subscribe({
      next: (doc) => {
        this.dossier.set({ ...dossier, documents: [...dossier.documents, doc] });
        this.addingDocumentSection.set(null);
        this.addingDocument.set(false);
        this.notifications.success('Pièce ajoutée.');
        this.refreshUpdatedAt(dossier.id);
      },
      error: () => this.addingDocument.set(false),
    });
  }

  /** DossierDocument touches its parent dossier (bumps updated_at) — refresh the local copy after
   * every document mutation so the NEXT optimistic-lock-guarded action (save étapes, sync) doesn't
   * incorrectly 409 against a now-stale timestamp still held from the initial page load. */
  private refreshUpdatedAt(dossierId: number): void {
    this.dossierService.getUpdatedAt(dossierId).subscribe((res) => {
      const current = this.dossier();
      if (current) {
        this.dossier.set({ ...current, updatedAt: res.updatedAt });
      }
    });
  }

  protected removeDocument(doc: DossierDocument): void {
    if (doc.fichierId != null) {
      this.notifications.error("Ce document a un fichier attaché — détachez-le d'abord depuis le détail du dossier.");
      return;
    }

    this.confirmDialog
      .confirm({
        title: 'Retirer cet emplacement de document ?',
        message: `« ${this.documentTypeLabel(doc.documentTypeId)} » sera retiré du dossier. Cette action est irréversible.`,
        confirmLabel: 'Retirer',
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const dossier = this.dossier();
        if (!dossier) return;

        this.removingDocumentId.set(doc.id);
        this.workflowService.removeDocumentSlot(dossier.id, doc.id).subscribe({
          next: () => {
            this.dossier.set({ ...dossier, documents: dossier.documents.filter((d) => d.id !== doc.id) });
            this.removingDocumentId.set(null);
            this.notifications.success('Emplacement retiré.');
            this.refreshUpdatedAt(dossier.id);
          },
          error: () => this.removingDocumentId.set(null),
        });
      });
  }

  protected invalidFieldsCount(): number {
    return this.etapesArray.controls.reduce(
      (count, group) => count + Object.values(group.controls).filter((control) => control.invalid).length,
      0
    );
  }

  protected submitEtapes(): void {
    const dossier = this.dossier();
    if (!dossier || this.form.invalid || this.etapesArray.length === 0) {
      this.form.markAllAsTouched();
      return;
    }

    const etapes: ProcessStep[] = this.etapesArray.controls.map((step, index) => ({
      ordre: index + 1,
      code: step.controls['code'].value,
      label: step.controls['label'].value,
      description: step.controls['description'].value || undefined,
      delaiJours: step.controls['delaiJours'].value ?? undefined,
    }));

    this.savingEtapes.set(true);
    this.workflowService.updateEtapesSnapshot(dossier.id, etapes, dossier.updatedAt).subscribe({
      next: (updated) => {
        this.dossier.set(updated);
        this.loadEtapesIntoForm(updated);
        this.savingEtapes.set(false);
        this.notifications.success('Étapes du dossier mises à jour.');
      },
      error: () => this.savingEtapes.set(false),
    });
  }

  protected syncFromTemplate(): void {
    const dossier = this.dossier();
    if (!dossier) return;

    this.confirmDialog
      .confirm({
        title: 'Mettre à jour depuis le modèle ?',
        message:
          "Les étapes et pièces obligatoires de ce dossier seront réactualisées depuis la version actuelle du modèle de processus. Aucune pièce déjà fournie ne sera jamais supprimée.",
        confirmLabel: 'Mettre à jour',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;

        this.syncing.set(true);
        this.workflowService.syncFromTemplate(dossier.id, dossier.updatedAt).subscribe({
          next: (result) => {
            this.dossier.set(result);
            this.loadEtapesIntoForm(result);
            this.syncing.set(false);
            this.notifications.success(
              `Synchronisé depuis le modèle : ${result.documentsAdded} pièce(s) ajoutée(s), ${result.documentsUpdated} mise(s) à jour.`
            );
          },
          error: () => this.syncing.set(false),
        });
      });
  }

  protected backToDossier(): void {
    const id = this.dossier()?.id;
    this.router.navigate(id ? ['/dossiers', id] : ['/dossiers']);
  }
}
