/** Fine-grained permissions — resolved server-side per user's dynamic-RBAC role, shipped as User.permissions[]. Mirrors backend App\Enums\Permission. */
export enum Permission {
  RavitaillementRead = 'ravitaillement:read',
  RavitaillementWrite = 'ravitaillement:write',
  RavitaillementValidate = 'ravitaillement:validate',
  AnomaliesRead = 'anomalies:read',
  VehiclesRead = 'vehicles:read',
  VehiclesWrite = 'vehicles:write',
  ChauffeursRead = 'chauffeurs:read',
  ChauffeursManage = 'chauffeurs:manage',
  DocumentTypesManage = 'document-types:manage',
  ReferenceDataManage = 'reference-data:manage',
  SettingsManage = 'settings:manage',
  FinancesRead = 'finances:read',
}
