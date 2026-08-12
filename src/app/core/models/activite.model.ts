import { Branche } from './branche.model';
import { Formateur } from './formateur.model';
import { User } from './user.model';

export type TypeActivite = 'formation' | 'communautaire' | 'affaire' | 'international';
export type ModePresence = 'nominatif' | 'compteur';

export interface Activite {
  id: number;
  titre: string;
  description?: string;
  date_heure: string;  // ISO string
  lieu?: string;
  type: TypeActivite;
  mode_presence: ModePresence;
  branche_principale_id: number;
  branchePrincipale?: Branche;
  branchesSecondaires?: Branche[];
  formateurs?: (Formateur & { pivot: { role: 'principal' | 'assistant' } })[];
  created_by?: number;
  createur?: User;
}