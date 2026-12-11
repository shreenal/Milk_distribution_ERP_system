import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "../../shared/components";

import type { Driver } from "../types/drivers.types";

interface DriversTableProps {
  drivers: Driver[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function DriversTable({
  drivers,
  onEdit,
  onDelete,
  isDeleting = false,
}: DriversTableProps) {
  return (
    <MasterTable
      headers={[
        { label: "Name" },
        { label: "Contact" },
        { label: "Vehicle" },
        { label: "Status", align: "center" },
      ]}
      hasActions
      empty={drivers.length === 0}
      emptyMessage="No drivers found"
    >
      {drivers.map((driver) => (
        <MasterTableRow key={driver.id}>
          <MasterTableCell className="font-medium">
            {driver.name}
          </MasterTableCell>

          <MasterTableCell>{driver.contact ?? "—"}</MasterTableCell>

          <MasterTableCell>
            {driver.master_vehicle
              ? `${driver.master_vehicle.vehicle_number}${
                  driver.master_vehicle.is_active ? "" : " (inactive)"
                }`
              : "—"}
          </MasterTableCell>

          <MasterTableCell align="center">
            <MasterStatusBadge active={driver.is_active} />
          </MasterTableCell>

          <MasterTableActions
            entity="driver"
            name={driver.name}
            onEdit={() => onEdit(driver.id)}
            onDelete={() => onDelete(driver.id)}
            isDeleting={isDeleting}
          />
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
