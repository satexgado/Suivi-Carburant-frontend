import { Specialite } from './specialite.model';
import { User } from './user.model';

export type Grade = 'stagiaire' | 'junior' | 'confirme' | 'senior' | 'expert';

export interface Formateur {
  id: number;
  user_id: number;
  user?: User;
  grade: Grade;
  cv?: string;
  specialites?: Specialite[];
}