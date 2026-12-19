import { Badge } from "@/shared/components/ui/badge";

import { MasterDetailField, MasterSection } from "../../shared/components";

import { ConfigurationStatusBadge } from "./ConfigurationStatusBadge";
import DistributorRatesTable from "./DistributorRatesTable";
import { ProcurementRulesSection } from "./ProcurementRulesSection";
import { ProductLinksSection } from "./ProductLinksSection";
import { ProductRatesTable } from "./ProductRatesTable";
import { TrayConfigurationSection } from "./TrayConfigurationSection";
import { DistributorProductPrioritiesSection } from "./DistributorProductPrioritiesSection";
import type { ProductConfiguration } from "../types/products.types";

interface ProductConfigurationViewProps {
  configuration: ProductConfiguration;
  isLoading?: boolean;
}

export function ProductConfigurationView({
  configuration,
  isLoading = false,
}: ProductConfigurationViewProps) {
  if (isLoading) {
    return (
      <div className="p-4 text-center text-muted-foreground">
        Loading configuration...
      </div>
    );
  }

  const {
    master_brand,
    master_product_group,
    product_links,
    procurement_rules,
    distributor_product_priorities,
  } = configuration;

  return (
    <div className="space-y-6">
      <MasterSection title="Configuration Status">
        <ConfigurationStatusBadge configuration={configuration} showDetails />
      </MasterSection>

      <MasterSection title="Product Master Data">
        <div className="grid grid-cols-2 gap-4">
          <MasterDetailField label="Product Name">
            {configuration.name}
          </MasterDetailField>

          <MasterDetailField label="HSN Code" className="font-mono">
            {configuration.hsn_code ?? "—"}
          </MasterDetailField>

          <MasterDetailField label="Product Code" className="font-mono">
            {configuration.code}
          </MasterDetailField>

          <MasterDetailField label="Brand">
            {master_brand.name}
          </MasterDetailField>

          <MasterDetailField label="Product Group">
            {master_product_group.name}
            <Badge variant="secondary" className="ml-2">
              {master_product_group.category}
            </Badge>
          </MasterDetailField>

          <MasterDetailField label="Product Type">
            {configuration.master_product_type?.name || "—"}
          </MasterDetailField>

          <MasterDetailField label="Packaging">
            {configuration.packaging_size} {configuration.packaging_unit}
            {configuration.master_packaging_type &&
              ` (${configuration.master_packaging_type.name})`}
          </MasterDetailField>

          <MasterDetailField label="Order Unit">
            {configuration.product_order_unit?.order_unit_type?.name || "—"}
          </MasterDetailField>

          <MasterDetailField label="Units Per Order Unit">
            {configuration.product_order_unit?.units_per_order_unit ?? "—"}
          </MasterDetailField>

          <MasterDetailField label="Pricing Quantity">
            {configuration.product_order_unit?.pricing_quantity ?? "—"}
          </MasterDetailField>

          <MasterDetailField label="Pricing Unit">
            {configuration.product_order_unit?.pricing_unit ?? "—"}
          </MasterDetailField>

          <MasterDetailField label="GST">
            {configuration.gst_percentage}%
          </MasterDetailField>
        </div>
      </MasterSection>

      <ProcurementRulesSection
        product={configuration}
        procurementRules={procurement_rules}
      />

      <DistributorProductPrioritiesSection
        product={configuration}
        priorities={distributor_product_priorities}
      />

      <ProductLinksSection
        productId={configuration.id}
        productLinks={product_links}
      />

      <DistributorRatesTable
        productId={configuration.id}
        productLinks={product_links}
      />

      <ProductRatesTable
        productId={configuration.id}
        productLinks={product_links}
      />

      <TrayConfigurationSection
        product={configuration}
        trayRules={master_product_group.product_tray_rule}
      />
    </div>
  );
}
