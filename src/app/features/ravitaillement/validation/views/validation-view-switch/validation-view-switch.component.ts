import { Component, input, output } from '@angular/core';

export type ValidationViewMode = 'simple' | 'dossier' | 'tableau' | 'analyse';

/** Segmented control that switches the Validation screen between its four layouts. */
@Component({
  selector: 'app-validation-view-switch',
  templateUrl: './validation-view-switch.component.html',
  styleUrl: './validation-view-switch.component.scss',
})
export class ValidationViewSwitchComponent {
  readonly mode = input.required<ValidationViewMode>();
  readonly modeChange = output<ValidationViewMode>();

  protected readonly options: { value: ValidationViewMode; label: string; icon: string; title: string }[] = [
    { value: 'simple', label: 'Simple', icon: 'fas fa-list', title: 'Liste épurée : à vérifier / sans problème, le détail s\'ouvre dans un tiroir' },
    { value: 'dossier', label: 'Dossier', icon: 'fas fa-columns', title: 'File à gauche, dossier complet de la demande à droite' },
    { value: 'tableau', label: 'Tableau', icon: 'fas fa-table', title: 'Tableau groupé : à examiner / prêtes à valider' },
    { value: 'analyse', label: 'Analyse', icon: 'fas fa-chart-bar', title: 'File par gravité et analyse chiffrée de l\'anomalie' },
  ];
}