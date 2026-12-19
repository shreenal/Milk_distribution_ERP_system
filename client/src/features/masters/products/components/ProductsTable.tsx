import { Settings2 } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "../../shared/components";

import type { ProductWithRelations } from "../types/products.types";

interface ProductsTableProps {
  products: ProductWithRelations[];
  onEdit: (id: number) => void;
  onViewConfiguration: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export default function ProductsTable({
  products,
  onEdit,
  onViewConfiguration,
  onDelete,
  isDeleting = false,
}: ProductsTableProps) {
  return (
    <MasterTable
      headers={[
        { label: "Product Name" },
        { label: "HSN Code" },
        { label: "Code" },
        { label: "Brand" },
        { label: "Product Group" },
        { label: "Product Type" },
        { label: "Packaging Type" },
        { label: "Packaging Size" },
        { label: "Unit" },
        { label: "Order Unit" },
        { label: "Pricing Qty" },
        { label: "Pricing Unit" },
        { label: "GST %" },
        { label: "Default", align: "center" },
        { label: "Display Order", align: "center" },
        { label: "Status", align: "center" },
      ]}
      hasActions
      empty={products.length === 0}
      emptyMessage="No products found"
    >
      {products.map((product) => (
        <MasterTableRow key={product.id}>
          <MasterTableCell className="font-medium">
            {product.name}
          </MasterTableCell>

          <MasterTableCell className="font-mono whitespace-nowrap">
            {product.hsn_code ?? "—"}
          </MasterTableCell>

          <MasterTableCell className="font-mono whitespace-nowrap">
            {product.code}
          </MasterTableCell>

          <MasterTableCell>{product.master_brand.name}</MasterTableCell>

          <MasterTableCell>{product.master_product_group.name}</MasterTableCell>

          <MasterTableCell>
            {product.master_product_type?.name ?? "—"}
          </MasterTableCell>

          <MasterTableCell>
            {product.master_packaging_type?.name ?? "—"}
          </MasterTableCell>

          <MasterTableCell>{product.packaging_size}</MasterTableCell>

          <MasterTableCell>{product.packaging_unit}</MasterTableCell>

          <MasterTableCell>
            {product.product_order_unit.order_unit_type?.name ?? "—"}
          </MasterTableCell>

          <MasterTableCell>
            {product.product_order_unit.pricing_quantity}
          </MasterTableCell>

          <MasterTableCell>
            {product.product_order_unit.pricing_unit}
          </MasterTableCell>

          <MasterTableCell>{product.gst_percentage}</MasterTableCell>

          <MasterTableCell align="center">
            {product.show_by_default ? "Yes" : "No"}
          </MasterTableCell>

          <MasterTableCell align="center">
            {product.display_order ?? "—"}
          </MasterTableCell>

          <MasterTableCell align="center">
            <MasterStatusBadge active={product.is_active} />
          </MasterTableCell>

          {/* <MasterTableActions>
            <Button
              variant="ghost"
              size="icon-sm"
              title="View configuration"
              aria-label={`Configuration for ${product.code}`}
              onClick={() => onViewConfiguration(product.id)}
            >
              <Settings className="size-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon-sm"
              title="Edit product"
              aria-label={`Edit ${product.code}`}
              onClick={() => onEdit(product.id)}
            >
              <Edit className="size-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon-sm"
              title="Delete product"
              aria-label={`Delete ${product.code}`}
              onClick={() => onDelete(product.id)}
              disabled={isDeleting}
            >
              <Trash2 className="size-4" />
            </Button>
          </MasterTableActions> */}
          <MasterTableActions
            entity="product"
            name={product.name}
            onEdit={() => onEdit(product.id)}
            onDelete={() => onDelete(product.id)}
            isDeleting={isDeleting}
          >
            <Button
              variant="ghost"
              size="icon-sm"
              title="View configuration"
              aria-label={`Configuration for ${product.name}`}
              onClick={() => onViewConfiguration(product.id)}
            >
              <Settings2 className="size-4" />
            </Button>
          </MasterTableActions>
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
