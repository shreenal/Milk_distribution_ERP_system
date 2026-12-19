import { useMemo } from "react";
import {
  AllCommunityModule,
  ModuleRegistry,
  themeQuartz,
  type ColDef,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";

import type {
  DistributorTransferColumnNode,
  DistributorTransferRow,
} from "../types/distributor-transfer.types";

ModuleRegistry.registerModules([AllCommunityModule]);

type DistributorTransferGridProps = {
  columns: DistributorTransferColumnNode[];
  rows: DistributorTransferRow[];
};

function buildColumnDefs(
  nodes: DistributorTransferColumnNode[],
): ColDef<DistributorTransferRow>[] {
  return nodes.map((node) => {
    if (node.children && node.children.length > 0) {
      return {
        headerName: node.headerName,
        children: buildColumnDefs(node.children),
      };
    }

    return {
      headerName: node.headerName,
      field: node.field,
      editable: false,
      type: "numericColumn",
      minWidth: 90,
    };
  });
}

export function DistributorTransferGrid({
  columns,
  rows,
}: DistributorTransferGridProps) {
  const columnDefs = useMemo(() => buildColumnDefs(columns), [columns]);

  return (
    <div className="ag-theme-quartz h-full w-full">
      <div className="w-full">
        <AgGridReact<DistributorTransferRow>
          theme={themeQuartz}
          rowData={rows}
          columnDefs={columnDefs}
          domLayout="autoHeight"
          defaultColDef={{
            resizable: true,
            sortable: false,
            filter: false,
          }}
          suppressMovableColumns
        />
      </div>
    </div>
  );
}
