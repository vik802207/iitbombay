export type Role = "ADMIN" | "AUDITOR" | "TECHNICIAN";

export interface User {
  id: number;
  username: string;
  role: Role;
  is_active: boolean;
  date_joined: string;
  last_login: string | null;
}

export interface Pallet {
  id: number;
  pallet_number: string;
  barcode: string;
  item_name: string;
  quantity: number;
  status: "STORED" | "UNLOADED";
  location_code: string | null;
  loaded_at: string;
  loaded_by_username: string | null;
}

export interface FloorCell {
  code: string;
  column: string;
  row: number;
  kind: "TRANSFER" | "STORAGE";
  occupied: boolean;
  pallet: Pallet | null;
}

export interface WarehouseSummary {
  total_storage: number;
  occupied: number;
  free: number;
  transfer_point: string;
  occupancy_rate_percent?: number;
}

export interface ShuttleStatus {
  identifier: string;
  status: "ONLINE" | "IDLE" | "BUSY" | "MAINTENANCE";
  battery_percent: number;
  last_location_code: string;
  updated_at: string;
  total_movements: number;
}

export interface WarehouseMapResponse {
  grid: FloorCell[];
  summary: WarehouseSummary;
  shuttle: ShuttleStatus;
  server_time: string;
}

export interface LoadPalletPayload {
  pallet_number: string;
  barcode: string;
  item_name: string;
  quantity: number;
  destination_location: string;
}

export interface OperationResponse {
  message: string;
  pallet: Pallet;
  movement: WarehouseMovement;
  summary: WarehouseSummary;
}

export interface DailyOccupancyPoint {
  date: string;
  occupied_count: number;
  free_count: number;
  is_synthetic: boolean;
  updated_at: string;
}

export interface WarehouseMovement {
  id: number;
  action: "LOAD" | "UNLOAD";
  pallet_number: string;
  barcode: string;
  item_name: string;
  quantity: number;
  from_location_code: string;
  to_location_code: string;
  shuttle_identifier: string;
  performed_by_username: string | null;
  created_at: string;
}

export interface AuditorDashboardResponse {
  summary: WarehouseSummary & { occupancy_rate_percent: number };
  history_definition: string;
  history_7d: DailyOccupancyPoint[];
  pallets: Pallet[];
  recent_movements: WarehouseMovement[];
}
