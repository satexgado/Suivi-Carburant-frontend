import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { FormArray, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { ProcessTemplateService } from '../data/process-template.service';
import { DocumentTypeService } from '../../document-types/data/document-type.service';
import { NotificationService } from '../../../core/services/notification.service';
import {
  DossierType,
  ProcessStep,
  ProcessTemplate,
  TemplateDocumentRequirement,
} from '../../../core/models/process-template/process-template.model';
import { DocumentType } from '../../../core/models/document-type/document-type.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DraftRecoveryBannerComponent } from '../../../shared';
import { FormDraftHandle, FormDraftService } from '../../../core/services/form-draft.service';
import { vibrateTap } from '../../../core/utils/haptics.util';

const DOSSIER_TYPE_LABELS: Record<DossierType, string> = {
  [DossierType.CarteGrise]: 'Carte grise',
  [DossierType.Immatriculation]: 'Immatriculation',
  [DossierType.ChangementTitulaire]: 'Changement de titulaire',
  [DossierType.VehiculeImporte]: 'Véhicule importé',
};

@Component({
  selector: 'app-process-template-form',
  imports: [ReactiveFormsModule, RouterLink, DsCardComponent, CdkDropList, CdkDrag, CdkDragHandle, DraftRecoveryBannerComponent],
  templateUrl: './process-template-form.component.html',
  styleUrl: './process-template-form.component.scss',
})
export class ProcessTemplateFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly processTemplateService = inject(ProcessTemplateService);
  private readonly documentTypeService = inject(DocumentTypeService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formDraftService = inject(FormDraftService);
  private readonly destroyRef = inject(DestroyRef);
  protected draft!: FormDraftHandle;

  protected readonly saving = signal(false);
  protected readonly editingId = signal<number | null>(null);
  protected readonly documentTypes = signal<DocumentType[]>([]);
  protected readonly dossierTypes = Object.values(DossierType);

  protected readonly form = this.fb.group({
    code: ['', [Validators.required, Validators.maxLength(50)]],
    label: ['', [Validators.required, Validators.maxLength(255)]],
    dossierType: this.fb.control<DossierType | ''>('', Validators.required),
    actif: [true],
    etapes: this.fb.array<FormGroup>([]),
    documentsRequis: this.fb.array<FormGroup>([]),
  });

  ngOnInit(): void {
    this.documentTypeService.list({ per_page: 100 }).subscribe((response) => this.documentTypes.set(response.data));

    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('id');

      if (!idParam) {
        this.editingId.set(null);
        this.resetForm();

        const dupId = this.route.snapshot.queryParamMap.get('dup');
        if (dupId) {
          this.processTemplateService.get(Number(dupId)).subscribe((template) => this.patchFormForDuplicate(template));
        } else {
          this.addEtape();
        }

        this.draft = this.formDraftService.attach('process-template-form', this.form, this.destroyRef);
        return;
      }

      const id = Number(idParam);
      this.editingId.set(id);
      this.draft = this.formDraftService.attach(`process-template-form:edit:${id}`, this.form, this.destroyRef);
      this.processTemplateService.get(id).subscribe((template) => this.patchForm(template));
    });
  }

  /** Rebuilds the etapes/documentsRequis FormArrays from a stored draft's raw value — a plain
   * form.patchValue() can't grow/shrink FormArrays, so this mirrors patchForm()'s array-rebuild logic. */
  protected readonly applyDraft = (value: unknown): void => {
    const draftValue = value as {
      code: string;
      label: string;
      dossierType: DossierType | '';
      actif: boolean;
      etapes: ProcessStep[];
      documentsRequis: TemplateDocumentRequirement[];
    };

    this.form.patchValue({
      code: draftValue.code,
      label: draftValue.label,
      dossierType: draftValue.dossierType,
      actif: draftValue.actif,
    });

    this.etapesArray.clear();
    (draftValue.etapes ?? []).forEach((step) => this.etapesArray.push(this.buildEtapeGroup(step)));

    this.documentsRequisArray.clear();
    (draftValue.documentsRequis ?? []).forEach((req) => this.documentsRequisArray.push(this.buildRequirementGroup(req)));
  };

  protected get etapesArray(): FormArray<FormGroup> {
    return this.form.controls.etapes;
  }

  protected get documentsRequisArray(): FormArray<FormGroup> {
    return this.form.controls.documentsRequis;
  }

  protected dossierTypeLabel(type: DossierType): string {
    return DOSSIER_TYPE_LABELS[type] ?? type;
  }

  protected toggleActif(): void {
    vibrateTap();
    this.form.controls.actif.setValue(!this.form.controls.actif.value);
  }

  /** Keyed by FormGroup identity (not index) so collapse state survives reordering — a step's control instance is preserved across move/drag operations (removeAt + insert of the same control), only its position changes. */
  protected readonly collapsedSteps = signal<Set<FormGroup>>(new Set());

  protected isStepCollapsed(stepGroup: FormGroup): boolean {
    return this.collapsedSteps().has(stepGroup);
  }

  protected toggleStepCollapsed(stepGroup: FormGroup): void {
    const next = new Set(this.collapsedSteps());
    if (next.has(stepGroup)) {
      next.delete(stepGroup);
    } else {
      next.add(stepGroup);
    }
    this.collapsedSteps.set(next);
  }

  /** Progressive disclosure (plan Bloc F) — description/délaiJours stay hidden behind "Options avancées" until opened, same per-FormGroup-identity keying as collapsedSteps. */
  protected readonly advancedOpenSteps = signal<Set<FormGroup>>(new Set());

  protected isAdvancedOpen(stepGroup: FormGroup): boolean {
    return this.advancedOpenSteps().has(stepGroup);
  }

  protected toggleAdvanced(stepGroup: FormGroup): void {
    const next = new Set(this.advancedOpenSteps());
    if (next.has(stepGroup)) {
      next.delete(stepGroup);
    } else {
      next.add(stepGroup);
    }
    this.advancedOpenSteps.set(next);
  }

  protected addEtape(): void {
    this.etapesArray.push(this.buildEtapeGroup());
  }

  /** Documents whose etapeCode matches this step's current code — recomputed on every change-detection pass, so renaming a step's code live-regroups its documents. */
  protected documentsForStep(stepGroup: FormGroup): { index: number; group: FormGroup }[] {
    const stepCode = (stepGroup.controls['code'].value as string)?.trim();
    if (!stepCode) {
      return [];
    }
    return this.documentsRequisArray.controls
      .map((group, index) => ({ index, group }))
      .filter(({ group }) => (group.controls['etapeCode'].value as string)?.trim() === stepCode);
  }

  /** Documents with no etapeCode, or whose etapeCode no longer matches any existing step (e.g. after that step was deleted or renamed). */
  protected generalDocuments(): { index: number; group: FormGroup }[] {
    const stepCodes = new Set(
      this.etapesArray.controls
        .map((group) => (group.controls['code'].value as string)?.trim())
        .filter((code): code is string => !!code)
    );
    return this.documentsRequisArray.controls
      .map((group, index) => ({ index, group }))
      .filter(({ group }) => {
        const etapeCode = (group.controls['etapeCode'].value as string)?.trim();
        return !etapeCode || !stepCodes.has(etapeCode);
      });
  }

  /** Deleting a step never deletes its linked documents — they fall through to "Documents généraux" automatically (documentsForStep/generalDocuments both key off live step codes), we just surface that so it isn't silently invisible. */
  protected removeEtape(index: number): void {
    const linkedCount = this.documentsForStep(this.etapesArray.at(index)).length;
    this.etapesArray.removeAt(index);
    if (linkedCount > 0) {
      this.notifications.info(
        `${linkedCount} document${linkedCount > 1 ? 's' : ''} déplacé${linkedCount > 1 ? 's' : ''} vers "Documents généraux".`
      );
    }
  }

  protected moveEtapeUp(index: number): void {
    if (index === 0) {
      return;
    }
    const control = this.etapesArray.at(index);
    this.etapesArray.removeAt(index);
    this.etapesArray.insert(index - 1, control);
  }

  protected moveEtapeDown(index: number): void {
    if (index === this.etapesArray.length - 1) {
      return;
    }
    const control = this.etapesArray.at(index);
    this.etapesArray.removeAt(index);
    this.etapesArray.insert(index + 1, control);
  }

  /** Drag-reorder: same remove-then-insert approach as moveEtapeUp/moveEtapeDown, just triggered by a drop event instead of a button click. */
  protected onEtapeDrop(event: CdkDragDrop<FormGroup[]>): void {
    if (event.previousIndex === event.currentIndex) {
      return;
    }
    const control = this.etapesArray.at(event.previousIndex);
    this.etapesArray.removeAt(event.previousIndex);
    this.etapesArray.insert(event.currentIndex, control);
  }

  protected addDocumentRequirement(): void {
    this.documentsRequisArray.push(this.buildRequirementGroup());
  }

  /** Same as addDocumentRequirement, but pre-links the new row to a step so it renders nested under that step's card instead of "Documents généraux". */
  protected addDocumentRequirementForStep(stepCode: string): void {
    const group = this.buildRequirementGroup();
    group.controls['etapeCode'].setValue(stepCode);
    this.documentsRequisArray.push(group);
  }

  protected removeDocumentRequirement(index: number): void {
    this.documentsRequisArray.removeAt(index);
  }

  /** Explicit toggle (rather than relying on native label-click-forwards-to-hidden-checkbox
   * behavior, which is inconsistent) so the badge is reliably clickable anywhere on its surface. */
  protected toggleObligatoire(index: number): void {
    vibrateTap();
    const control = this.documentsRequisArray.at(index).controls['obligatoire'];
    control.setValue(!control.value);
  }

  /** Counts individual invalid fields, not just invalid groups — drills into the etapes/documentsRequis
   * FormArrays (each a nested FormGroup) rather than treating each array as a single invalid unit. */
  protected invalidFieldsCount(): number {
    const topLevel = [this.form.controls.code, this.form.controls.label, this.form.controls.dossierType].filter(
      (control) => control.invalid
    ).length;

    const nested = [...this.etapesArray.controls, ...this.documentsRequisArray.controls].reduce(
      (count, group) => count + Object.values(group.controls).filter((control) => control.invalid).length,
      0
    );

    return topLevel + nested;
  }

  protected submit(): void {
    if (this.form.invalid || this.etapesArray.length === 0) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const payload: Partial<ProcessTemplate> = {
      code: raw.code,
      label: raw.label,
      dossierType: raw.dossierType as DossierType,
      actif: raw.actif,
      etapes: raw.etapes.map((step, index) => ({
        ordre: index + 1,
        code: step['code'],
        label: step['label'],
        description: step['description'] || undefined,
        delaiJours: step['delaiJours'] ?? undefined,
      })),
      documentsRequis: raw.documentsRequis.map((req) => ({
        documentTypeId: Number(req['documentTypeId']),
        obligatoire: req['obligatoire'],
        etapeCode: req['etapeCode'] || undefined,
      })),
    };

    this.saving.set(true);
    const id = this.editingId();
    const request = id
      ? this.processTemplateService.updateOne(id, payload)
      : this.processTemplateService.createOne(payload);

    request.subscribe({
      next: () => {
        this.notifications.success(id ? 'Modèle modifié.' : 'Modèle créé.');
        this.draft.clear();
        this.router.navigate(['/admin/process-templates']);
      },
      error: () => this.saving.set(false),
    });
  }

  private buildEtapeGroup(step?: ProcessStep): FormGroup {
    return this.fb.group({
      code: [step?.code ?? '', Validators.required],
      label: [step?.label ?? '', Validators.required],
      description: [step?.description ?? ''],
      delaiJours: this.fb.control<number | null>(step?.delaiJours ?? null),
    });
  }

  private buildRequirementGroup(req?: TemplateDocumentRequirement): FormGroup {
    return this.fb.group({
      documentTypeId: this.fb.control<number | null>(req?.documentTypeId ?? null, Validators.required),
      obligatoire: [req?.obligatoire ?? true],
      etapeCode: [req?.etapeCode ?? ''],
    });
  }

  private resetForm(): void {
    this.form.reset({ code: '', label: '', dossierType: '', actif: true });
    this.etapesArray.clear();
    this.documentsRequisArray.clear();
  }

  private patchForm(template: ProcessTemplate): void {
    this.form.patchValue({
      code: template.code,
      label: template.label,
      dossierType: template.dossierType,
      actif: template.actif,
    });

    this.etapesArray.clear();
    [...template.etapes]
      .sort((a, b) => a.ordre - b.ordre)
      .forEach((step) => this.etapesArray.push(this.buildEtapeGroup(step)));

    this.documentsRequisArray.clear();
    template.documentsRequis.forEach((req) => this.documentsRequisArray.push(this.buildRequirementGroup(req)));
  }

  /** "Dupliquer" — same as patchForm, except `code` stays empty (unique per template, the only blocking field on submit). */
  private patchFormForDuplicate(template: ProcessTemplate): void {
    this.form.patchValue({
      label: template.label,
      dossierType: template.dossierType,
      actif: template.actif,
    });

    this.etapesArray.clear();
    [...template.etapes]
      .sort((a, b) => a.ordre - b.ordre)
      .forEach((step) => this.etapesArray.push(this.buildEtapeGroup(step)));

    this.documentsRequisArray.clear();
    template.documentsRequis.forEach((req) => this.documentsRequisArray.push(this.buildRequirementGroup(req)));
  }
}
