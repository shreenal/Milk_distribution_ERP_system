import { Fragment, useState } from "react";
import { Settings2 } from "lucide-react";
import { Button } from "@/shared/components/ui/button";

import type { Distributor } from "../types/distributors.types";
import { useDistributorProcurementRules } from "../queries/useProcurementRules";
import { DistributorProcurementRulesSection } from "./DistributorProcurementRulesSection";

import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "../../shared/components";

interface DistributorsTableProps {
  distributors: Distributor[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function DistributorsTable({
  distributors,
  onEdit,
  onDelete,
  isDeleting = false,
}: DistributorsTableProps) {
  const [expandedDistributorId, setExpandedDistributorId] = useState<
    number | null
  >(null);

  const {
    data: procurementRules = [],
    isLoading: isProcurementRulesLoading,
    isError: isProcurementRulesError,
  } = useDistributorProcurementRules(expandedDistributorId);

  const handleProcurementRules = (id: number) => {
    setExpandedDistributorId((current) => (current === id ? null : id));
  };

  return (
    <MasterTable
      headers={[
        {
          label: "Name",
          align: "left",
        },
        {
          label: "Contact",
          align: "left",
        },
        {
          label: "Email",
          align: "left",
        },
        {
          label: "Status",
          align: "center",
        },
      ]}
      hasActions
      empty={distributors.length === 0}
      emptyMessage="No distributors found"
    >
      {distributors.map((distributor) => {
        const isExpanded = expandedDistributorId === distributor.id;

        return (
          <Fragment key={distributor.id}>
            <MasterTableRow>
              <MasterTableCell className="font-medium">
                {distributor.name}
              </MasterTableCell>

              <MasterTableCell>{distributor.contact || "—"}</MasterTableCell>

              <MasterTableCell>{distributor.email || "—"}</MasterTableCell>

              <MasterTableCell align="center">
                <MasterStatusBadge active={distributor.is_active} />
              </MasterTableCell>

              {/* <MasterTableActions>
                <Button
                  variant={isExpanded ? "secondary" : "ghost"}
                  size="icon-sm"
                  title="Configure procurement rules"
                  aria-label={`Procurement rules for ${distributor.name}`}
                  onClick={() => handleProcurementRules(distributor.id)}
                >
                  <Settings2 className="size-4" />
                </Button>

                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="Edit distributor"
                  aria-label={`Edit ${distributor.name}`}
                  onClick={() => onEdit(distributor.id)}
                >
                  <Edit className="size-4" />
                </Button>

                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="Delete distributor"
                  aria-label={`Delete ${distributor.name}`}
                  onClick={() => onDelete(distributor.id)}
                  disabled={isDeleting}
                >
                  <Trash2 className="size-4" />
                </Button>
              </MasterTableActions> */}
              <MasterTableActions
                entity="distributor"
                name={distributor.name}
                onEdit={() => onEdit(distributor.id)}
                onDelete={() => onDelete(distributor.id)}
                isDeleting={isDeleting}
              >
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="Configure procurement rules"
                  aria-label={`Procurement Rules for ${distributor.name}`}
                  onClick={() => handleProcurementRules(distributor.id)}
                >
                  <Settings2 className="size-4" />
                </Button>
              </MasterTableActions>
            </MasterTableRow>

            {isExpanded && (
              <MasterTableRow>
                <MasterTableCell colSpan={5} className="bg-muted/20">
                  {isProcurementRulesLoading ? (
                    <div className="p-6 text-center text-muted-foreground">
                      Loading procurement rules...
                    </div>
                  ) : isProcurementRulesError ? (
                    <div className="p-6 text-center text-destructive">
                      Failed to load procurement rules.
                    </div>
                  ) : (
                    <DistributorProcurementRulesSection
                      distributorId={distributor.id}
                      procurementRules={procurementRules}
                    />
                  )}
                </MasterTableCell>
              </MasterTableRow>
            )}
          </Fragment>
        );
      })}
    </MasterTable>
  );
}
