import { useEffect, useMemo, useState } from "react";
import { AgGridReact } from "ag-grid-react";
import type { ColDef, ColGroupDef } from "ag-grid-community";

import type {
  VehicleAllocationColumn,
  VehicleAllocationGroupSummary as VehicleAllocationGroupSummaryData,
  VehicleAllocationGroupSummaryRow,
} from "../types/vehicle-allocation.types";

type VehicleAllocationGroupSummaryProps = {
  summaries: Record<number, VehicleAllocationGroupSummaryData>;
};

export function VehicleAllocationGroupSummary({
  summaries,
}: VehicleAllocationGroupSummaryProps) {
  const brandSummaries = useMemo(() => Object.values(summaries), [summaries]);

  const [selectedBrandId, setSelectedBrandId] = useState<number | null>(null);

  useEffect(() => {
    if (brandSummaries.length === 0) {
      setSelectedBrandId(null);
      return;
    }

    setSelectedBrandId((current) =>
      current !== null && summaries[current]
        ? current
        : brandSummaries[0].brandId,
    );
  }, [brandSummaries, summaries]);

  const selectedSummary =
    selectedBrandId !== null ? summaries[selectedBrandId] : undefined;

  if (brandSummaries.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-base font-semibold">Group Summary</h3>

        <p className="text-xs text-muted-foreground">
          Total required quantity by group
        </p>
      </div>

      <div className="flex gap-2 border-b">
        {brandSummaries.map((summary) => (
          <button
            key={summary.brandId}
            type="button"
            onClick={() => setSelectedBrandId(summary.brandId)}
            className={
              selectedBrandId === summary.brandId
                ? "border-b-2 border-primary px-3 py-2 text-sm font-medium"
                : "px-3 py-2 text-sm text-muted-foreground"
            }
          >
            {summary.brandName}
          </button>
        ))}
      </div>

      {selectedSummary && <BrandGroupSummary summary={selectedSummary} />}
    </section>
  );
}

function BrandGroupSummary({
  summary,
}: {
  summary: VehicleAllocationGroupSummaryData;
}) {
  const columnDefs = useMemo<
    (
      | ColDef<VehicleAllocationGroupSummaryRow>
      | ColGroupDef<VehicleAllocationGroupSummaryRow>
    )[]
  >(
    () => [
      {
        headerName: "Group",
        field: "groupName",
        pinned: "left",
        width: 110,
        minWidth: 100,
        editable: false,
      },
      ...buildColumnDefs(summary.columns),
    ],
    [summary.columns],
  );

  const totalRow = useMemo(
    () => ({
      groupName: "Total",
      ...summary.totals,
    }),
    [summary.totals],
  );

  return (
    <div className="space-y-2">
      <div className="w-full overflow-x-auto">
        <div className="ag-theme-quartz w-full">
          <AgGridReact<VehicleAllocationGroupSummaryRow>
            rowData={summary.rows}
            pinnedBottomRowData={[totalRow]}
            columnDefs={columnDefs}
            domLayout="autoHeight"
            rowHeight={30}
            headerHeight={30}
            defaultColDef={{
              sortable: false,
              filter: false,
              resizable: true,
              editable: false,
            }}
          />
        </div>
      </div>
    </div>
  );
}

function buildColumnDefs(
  columns: VehicleAllocationColumn[],
): (
  | ColDef<VehicleAllocationGroupSummaryRow>
  | ColGroupDef<VehicleAllocationGroupSummaryRow>
)[] {
  return columns.map((column) => {
    if (column.children && column.children.length > 0) {
      return {
        headerName: column.headerName,
        children: buildColumnDefs(column.children),
      };
    }

    return {
      headerName: column.headerName,
      field: column.field,
      editable: false,
      type: "numericColumn",
      width: 80,
      minWidth: 80,
    };
  });
}
