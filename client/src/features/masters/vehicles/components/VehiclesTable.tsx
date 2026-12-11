import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "../../shared/components";

import type { Vehicle } from "../types/vehicles.types";

interface VehiclesTableProps {
  vehicles: Vehicle[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function VehiclesTable({
  vehicles,
  onEdit,
  onDelete,
  isDeleting = false,
}: VehiclesTableProps) {
  return (
    <MasterTable
      headers={[
        { label: "Vehicle Number" },
        { label: "Vehicle Name" },
        { label: "Capacity" },
        { label: "Status", align: "center" },
      ]}
      hasActions
      empty={vehicles.length === 0}
      emptyMessage="No vehicles found"
    >
      {vehicles.map((vehicle) => (
        <MasterTableRow key={vehicle.id}>
          <MasterTableCell>{vehicle.vehicle_number}</MasterTableCell>

          <MasterTableCell>{vehicle.vehicle_name ?? "—"}</MasterTableCell>

          <MasterTableCell>{vehicle.capacity ?? "—"}</MasterTableCell>

          <MasterTableCell align="center">
            <MasterStatusBadge active={vehicle.is_active} />
          </MasterTableCell>

          <MasterTableActions
            entity="vehicle"
            name={vehicle.vehicle_number}
            onEdit={() => onEdit(vehicle.id)}
            onDelete={() => onDelete(vehicle.id)}
            isDeleting={isDeleting}
          />
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
