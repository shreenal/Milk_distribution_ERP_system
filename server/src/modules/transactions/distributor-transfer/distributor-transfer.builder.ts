import { Injectable } from '@nestjs/common';
import { Prisma, SupplyCategory } from '../../../generated/prisma/client.js';
import {
  ProductColumnNode,
  ProductColumnsBuilder,
} from '../../../common/builders/product-columns.builder.js';
import {
  Product,
  TransferGrid,
  TransferSourceItem,
  TransferSummaryBuilder,
} from '../../../types/distributor-transfer.types.js';
import { toDecimal } from '../../../common/utils/money.util.js';

@Injectable()
export class DistributorTransferBuilder {
  constructor(private readonly productColumnsBuilder: ProductColumnsBuilder) {}
  buildTransferSummary(
    sourceItems: TransferSourceItem[],
  ): TransferSummaryBuilder[] {
    const summaries = new Map<string, TransferSummaryBuilder>();

    for (const item of sourceItems) {
      const qty = Number(item.delivered_qty ?? 0);

      if (qty <= 0) {
        continue;
      }

      const product = item.master_product;

      const supplierDistributorId = item.supplier_distributor_id;
      const supplierDistributorName = item.supplier_distributor.name;
      const ownerDistributor = item.owner_distributor;
      const ownerDistributorId = ownerDistributor.id;

      if (supplierDistributorId === ownerDistributorId) {
        continue;
      }

      const transferKey =
        `${supplierDistributorId}_` +
        `${ownerDistributorId}_` +
        `${product.brand_id}_` +
        `${product.product_group_id}`;

      let summary = summaries.get(transferKey);

      if (!summary) {
        summary = {
          supplierDistributor: {
            id: supplierDistributorId,
            name: supplierDistributorName,
          },

          ownerDistributor: {
            id: ownerDistributorId,
            name: ownerDistributor.name,
          },

          brand: {
            id: product.brand_id,
            name: product.master_brand.name,
          },

          productGroup: {
            id: product.product_group_id,
            name: product.master_product_group.name,
          },

          rows: [],
          products: [],
          productLabels: new Map<number, string>(),
        };

        summaries.set(transferKey, summary);
      }

      if (!summary.products.some((p) => p.id === product.id)) {
        summary.products.push(product);
      }
      if (!summary.productLabels.has(product.id)) {
        summary.productLabels.set(product.id, item.product_label);
      }

      let row = summary.rows[0];

      if (!row) {
        row = {};
        summary.rows.push(row);
      }

      const field = `product_${product.id}`;

      row[field] = toDecimal(row[field]).plus(qty).toNumber();
    }

    return Array.from(summaries.values());
  }

  private buildTransferColumns(
    products: Product[],
    includePackagingType: boolean,
  ): ProductColumnNode[] {
    const columns = this.productColumnsBuilder.buildGroupedColumns(
      products,
      includePackagingType,
    );

    const updateFields = (nodes: ProductColumnNode[]) => {
      for (const node of nodes) {
        if (node.field && node.productId) {
          node.field = `product_${node.productId}`;
        }

        if (node.children) {
          updateFields(node.children);
        }
      }
    };

    updateFields(columns);

    return columns;
  }

  buildTransferGrids(summaries: TransferSummaryBuilder[]): {
    transfers: TransferGrid[];
  } {
    const transfers: TransferGrid[] = [];

    for (const summary of summaries) {
      const firstProduct = summary.products[0];

      if (!firstProduct) {
        continue;
      }

      const includePackagingType =
        firstProduct.master_product_group.category === SupplyCategory.NON_MILK;
      transfers.push({
        supplierDistributor: summary.supplierDistributor,

        ownerDistributor: summary.ownerDistributor,

        brand: summary.brand,

        productGroup: summary.productGroup,

        columns: this.buildTransferColumns(
          summary.products,
          includePackagingType,
        ),

        rows: summary.rows,
      });
    }

    return {
      transfers,
    };
  }

  buildTransferEntities(
    orderPaperId: number,
    summaries: TransferSummaryBuilder[],
  ): Prisma.distributor_transferCreateManyInput[] {
    const transfers: Prisma.distributor_transferCreateManyInput[] = [];

    for (const summary of summaries) {
      for (const row of summary.rows) {
        for (const [field, value] of Object.entries(row)) {
          if (!field.startsWith('product_')) {
            continue;
          }

          const qty = Number(value ?? 0);

          if (qty <= 0) {
            continue;
          }

          const productId = Number(field.replace('product_', ''));

          transfers.push({
            order_paper_id: orderPaperId,
            supplier_distributor_id: summary.supplierDistributor.id,
            owner_distributor_id: summary.ownerDistributor.id,
            product_id: productId,
            transfer_qty: qty,
            product_label: summary.productLabels.get(productId) ?? null,
          });
        }
      }
    }

    return transfers;
  }
}
