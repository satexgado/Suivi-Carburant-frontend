import { VehicleType } from '../models/vehicle/vehicle.model';

const VEHICLE_TYPE_META: Record<VehicleType, { icon: string; label: string }> = {
  [VehicleType.Vp]: { icon: 'fas fa-car-side', label: 'Véhicule particulier' },
  [VehicleType.Utilitaire]: { icon: 'fas fa-truck', label: 'Utilitaire' },
  [VehicleType.Moto]: { icon: 'fas fa-motorcycle', label: 'Moto' },
};

export function vehicleTypeIcon(type: VehicleType): string {
  return VEHICLE_TYPE_META[type]?.icon ?? 'fas fa-car';
}

export function vehicleTypeLabel(type: VehicleType): string {
  return VEHICLE_TYPE_META[type]?.label ?? type;
}
