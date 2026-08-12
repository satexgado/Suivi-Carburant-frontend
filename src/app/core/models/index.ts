/** Backward-compatible re-exports — prefer direct imports from subfolders. */
export * from './auth/user.model';
export * from './auth/user-role.enum';
export * from './auth/permission.enum';
export * from './common/api-response.model';
export * from './common/pagination.model';
export * from './common/base-entity.model';
export * from './common/base-filter.model';
export * from './vehicle/vehicle.model';
export * from './vehicle/vehicle-filter.model';
export * from './document-type/document-type.model';
export * from './document-type/document-type-filter.model';
// client/, process-template/, dossier/, dashboard/ re-exports removed along with
// the immatriculation domain — see plan step 1.
