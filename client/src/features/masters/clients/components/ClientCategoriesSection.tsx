import { useState } from "react";
import { Trash2 } from "lucide-react";

import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";

import { getApiErrorMessage } from "@/shared/api/error";
import { useDistributorsActive } from "@/features/masters/distributors/queries/useDistributors";
import { useActiveProcurementRules } from "@/features/masters/distributors/queries/useProcurementRules";
import { MasterSection } from "../../shared/components/MasterSection";
import {
  MasterTable,
  MasterTableActions,
  MasterTableCell,
  MasterTableRow,
  MasterStatusBadge,
} from "../../shared/components";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";

import { useCreateClientCategory } from "../mutations/useCreateClientCategory";
import { useUpdateClientCategory } from "../mutations/useUpdateClientCategory";
import { useDeleteClientCategory } from "../mutations/useDeleteClientCategory";
import { useClientCategoriesByClient } from "../queries/useClientCategories";
import type { SupplyCategory } from "../types/client.types";

interface ClientCategoriesSectionProps {
  clientId: number;
}

const categories: SupplyCategory[] = ["MILK", "NON_MILK"];

export function ClientCategoriesSection({
  clientId,
}: ClientCategoriesSectionProps) {
  const [pendingSuppliers, setPendingSuppliers] = useState<
    Partial<Record<SupplyCategory, number>>
  >({});
  const {
    data: clientCategories = [],
    isLoading: isCategoriesLoading,
    isError,
    error,
  } = useClientCategoriesByClient(clientId);

  const { data: distributors = [], isLoading: isDistributorsLoading } =
    useDistributorsActive();

  const createCategory = useCreateClientCategory();
  const updateCategory = useUpdateClientCategory();
  const deleteCategory = useDeleteClientCategory();

  const { data: activeRules = [] } = useActiveProcurementRules();
  const getCategory = (category: SupplyCategory) =>
    clientCategories.find((item) => item.category === category);

  // Backend: a supplier needs an active procurement rule for the category.
  const suppliersFor = (category: SupplyCategory, currentId?: number) =>
    distributors.filter(
      (d) =>
        d.id === currentId ||
        activeRules.some(
          (r) => r.distributor_id === d.id && r.category === category,
        ),
    );

  // The mutation hooks show the error toast; swallow here so a failed call is
  // not an unhandled rejection.
  const handleSupplierChange = async (
    category: SupplyCategory,
    supplierDistributorId: number,
  ) => {
    try {
      await updateCategory.mutateAsync({
        clientId,
        category,
        data: {
          supplier_distributor_id: supplierDistributorId,
        },
      });
    } catch {
      // handled by the hook
    }
  };

  const handleAdd = async (
    category: SupplyCategory,
    supplierDistributorId: number,
  ) => {
    try {
      await createCategory.mutateAsync({
        client_id: clientId,
        category,
        supplier_distributor_id: supplierDistributorId,
      });

      setPendingSuppliers((current) => {
        const next = { ...current };
        delete next[category];
        return next;
      });
    } catch {
      // handled by the hook
    }
  };

  const handleRemove = async (category: SupplyCategory) => {
    try {
      await deleteCategory.mutateAsync({
        clientId,
        category,
      });
    } catch {
      // handled by the hook
    }
  };

  if (isCategoriesLoading || isDistributorsLoading) {
    return (
      <MasterSection title="Purchase Categories">
        <p className="text-sm text-muted-foreground">Loading categories...</p>
      </MasterSection>
    );
  }

  if (isError) {
    return (
      <MasterSection title="Purchase Categories">
        <p className="text-sm text-destructive">
          {getApiErrorMessage(error, "Failed to load client categories.")}
        </p>
      </MasterSection>
    );
  }

  return (
    <MasterSection
      title="Purchase Categories"
      description="Select the product categories this client is authorized to purchase and assign the supplier for each category."
    >
      <MasterTable
        headers={[
          { label: "Category" },
          { label: "Supplier" },
          { label: "Status", align: "center" },
        ]}
        hasActions
        empty={categories.length === 0}
        emptyMessage="No purchase categories configured."
      >
        {categories.map((category) => {
          const clientCategory = getCategory(category);
          const selected = !!clientCategory;

          return (
            <MasterTableRow key={category}>
              <MasterTableCell className="font-medium">
                <Badge variant={selected ? "default" : "secondary"}>
                  {category}
                </Badge>
              </MasterTableCell>

              <MasterTableCell>
                <Select
                  value={
                    selected
                      ? String(clientCategory.supplier_distributor_id)
                      : pendingSuppliers[category]
                        ? String(pendingSuppliers[category])
                        : ""
                  }
                  onValueChange={(value) => {
                    if (!value) {
                      return;
                    }

                    const supplierId = Number(value);

                    if (selected) {
                      void handleSupplierChange(category, supplierId);
                    } else {
                      setPendingSuppliers((current) => ({
                        ...current,
                        [category]: supplierId,
                      }));
                    }
                  }}
                  disabled={
                    selected
                      ? updateCategory.isPending
                      : createCategory.isPending
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select supplier" />
                  </SelectTrigger>

                  <SelectContent>
                    {suppliersFor(
                      category,
                      clientCategory?.supplier_distributor_id,
                    ).map((distributor) => (
                      <SelectItem
                        key={distributor.id}
                        value={String(distributor.id)}
                      >
                        {distributor.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </MasterTableCell>

              <MasterTableCell align="center">
                <MasterStatusBadge
                  active={selected}
                  activeLabel="Authorized"
                  inactiveLabel="Not authorized"
                />
              </MasterTableCell>

              <MasterTableActions>
                <Button
                  variant={selected ? "destructive" : "outline"}
                  size="sm"
                  onClick={() => {
                    if (selected) {
                      void handleRemove(category);
                      return;
                    }

                    const supplierId = pendingSuppliers[category];

                    if (supplierId) {
                      void handleAdd(category, supplierId);
                    }
                  }}
                  disabled={
                    selected
                      ? deleteCategory.isPending
                      : createCategory.isPending || !pendingSuppliers[category]
                  }
                >
                  {selected ? (
                    <>
                      <Trash2 className="mr-2 size-4" />
                      Remove
                    </>
                  ) : (
                    "Add"
                  )}
                </Button>
              </MasterTableActions>
            </MasterTableRow>
          );
        })}
      </MasterTable>
    </MasterSection>
  );
}
