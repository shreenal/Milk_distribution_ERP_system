import { Fragment } from "react";
import { Settings2 } from "lucide-react";

import { Button } from "@/shared/components/ui/button";

import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "../../shared/components";

import { ClientCategoriesSection } from "./ClientCategoriesSection";

import type { Client } from "../types/client.types";

interface ClientsTableProps {
  clients: Client[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  onCategories: (id: number) => void;
  categoriesClientId: number | null;
  isDeleting?: boolean;
}

export function ClientsTable({
  clients,
  onEdit,
  onDelete,
  onCategories,
  categoriesClientId,
  isDeleting = false,
}: ClientsTableProps) {
  return (
    <MasterTable
      headers={[
        { label: "Code" },
        { label: "Client" },
        { label: "Shop" },
        { label: "Contact" },
        { label: "Delivery Group" },
        { label: "Distributor" },
        { label: "Status", align: "center" },
      ]}
      hasActions
      empty={clients.length === 0}
      emptyMessage="No clients found"
    >
      {clients.map((client) => (
        <Fragment key={client.id}>
          <MasterTableRow>
            <MasterTableCell className="font-mono">
              {client.code ?? "—"}
            </MasterTableCell>

            <MasterTableCell className="font-medium">
              {client.name}
            </MasterTableCell>

            <MasterTableCell>{client.shop_name ?? "—"}</MasterTableCell>

            <MasterTableCell>{client.contact ?? "—"}</MasterTableCell>

            <MasterTableCell>
              {client.delivery_group?.name ?? "—"}
            </MasterTableCell>

            <MasterTableCell>
              {client.owner_distributor?.name ?? "—"}
            </MasterTableCell>

            <MasterTableCell align="center">
              <MasterStatusBadge active={client.is_active} />
            </MasterTableCell>

            <MasterTableActions
              entity="client"
              name={client.name}
              onEdit={() => onEdit(client.id)}
              onDelete={() => onDelete(client.id)}
              isDeleting={isDeleting}
            >
              <Button
                variant="ghost"
                size="icon-sm"
                title="Configure purchase categories"
                aria-label={`Purchase categories for ${client.name}`}
                onClick={() => onCategories(client.id)}
              >
                <Settings2 className="size-4" />
              </Button>
            </MasterTableActions>
          </MasterTableRow>

          {categoriesClientId === client.id && (
            <MasterTableRow className="bg-muted/20">
              <MasterTableCell colSpan={8} className="p-4">
                <ClientCategoriesSection clientId={client.id} />
              </MasterTableCell>
            </MasterTableRow>
          )}
        </Fragment>
      ))}
    </MasterTable>
  );
}
