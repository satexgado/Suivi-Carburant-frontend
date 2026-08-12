import { BaseFilter } from '../common/base-filter.model';

export enum TitulaireType {
  Particulier = 'particulier',
  Professionnel = 'professionnel',
}

/**
 * A vehicle's legal owner — distinct from the managing Client (see Vehicle.clientId).
 * When `clientId` is set this titulaire IS an existing client (the default/self case):
 * nom/prenom/nomLegal/email/etc. are null here and `displayName` is derived server-side
 * from that client. When `clientId` is null it's a genuine third party and those fields
 * carry the real data.
 */
export interface Titulaire {
  id: number;
  clientId?: number;
  displayName: string;
  type?: TitulaireType;
  nom?: string;
  prenom?: string;
  nomLegal?: string;
  email?: string;
  telephone?: string;
  adresse?: string;
  vehiclesCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface TitulaireFilter extends BaseFilter {
  type?: TitulaireType;
}
