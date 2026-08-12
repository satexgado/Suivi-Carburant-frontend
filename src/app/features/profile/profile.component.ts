import { Component } from '@angular/core';
import { DsCardComponent } from '../../design-system/ui/ds-card/ds-card.component';
import { ProfileInfoFormComponent } from './info-form/profile-info-form.component';

// "Mes notifications" (ProfileNotificationsListComponent, dossier_events-driven) was
// removed along with the immatriculation domain — see plan step 1.
@Component({
  selector: 'app-profile',
  imports: [DsCardComponent, ProfileInfoFormComponent],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent {}
