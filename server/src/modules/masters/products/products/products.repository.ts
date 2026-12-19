import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { isUniqueViolation } from '../../../../common/transactions/db-errors.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';

// The database index master_product_identity_nulls_equal_key is the last line
// of defence against two products with the same configuration, including
// milk products whose type / packaging are NULL (OD-3.7). The service check
// can race; this cannot.
function rethrowIfDuplicate(e: unknown): never {
  if (isUniqueViolation(e)) {
    throw new ConflictException(
      'A product with the same configuration already exists.',
    );
  }
  throw e;
}

@Injectable()
export class ProductsRepository {
  constructor(private readonly prisma: PrismaService) {}

  // G4: paged and searched product list.
  async findAllPaged(query: {
    page: number;
    pageSize: number;
    search?: string;
  }) {
    const term = query.search?.trim();
    const where = term
      ? {
          OR: [
            { name: { contains: term, mode: 'insensitive' as const } },
            { code: { contains: term, mode: 'insensitive' as const } },
            { hsn_code: { contains: term, mode: 'insensitive' as const } },
            {
              master_brand: {
                name: { contains: term, mode: 'insensitive' as const },
              },
            },
            {
              master_product_group: {
                name: { contains: term, mode: 'insensitive' as const },
              },
            },
            {
              master_product_type: {
                name: { contains: term, mode: 'insensitive' as const },
              },
            },
            {
              master_packaging_type: {
                name: { contains: term, mode: 'insensitive' as const },
              },
            },
          ],
        }
      : undefined;
    const include = {
      master_brand: true,
      master_product_group: true,
      master_product_type: true,
      master_packaging_type: true,
      product_order_unit: { include: { order_unit_type: true } },
    } as const;
    const orderBy = [
      { master_brand: { name: 'asc' as const } },
      { master_product_group: { name: 'asc' as const } },
      { packaging_size: 'asc' as const },
    ];
    const [items, total] = await this.prisma.$transaction([
      this.prisma.master_product.findMany({
        where,
        include,
        orderBy,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.master_product.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async findActive() {
    return this.prisma.master_product.findMany({
      where: {
        is_active: true,
      },
      include: {
        master_brand: true,
        master_product_group: true,
        master_product_type: true,
        master_packaging_type: true,
        product_order_unit: { include: { order_unit_type: true } },
      },
      orderBy: [
        {
          master_brand: {
            name: 'asc',
          },
        },
        {
          master_product_group: {
            name: 'asc',
          },
        },
        {
          packaging_size: 'asc',
        },
      ],
    });
  }

  async findById(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.master_product.findUnique({
      where: { id },
      include: {
        master_brand: true,
        master_product_group: true,
        master_product_type: true,
        master_packaging_type: true,
        product_order_unit: { include: { order_unit_type: true } },
      },
    });
  }

  async findDuplicate(
    brandId: number,
    productGroupId: number,
    productTypeId: number | null,
    packagingTypeId: number | null,
    packagingSize: Prisma.Decimal | number,
    packagingUnit: string,
  ) {
    return this.prisma.master_product.findFirst({
      where: {
        brand_id: brandId,
        product_group_id: productGroupId,
        product_type_id: productTypeId,
        packaging_type_id: packagingTypeId,
        packaging_size: packagingSize,
        packaging_unit: packagingUnit,
      },
    });
  }

  // Names are unique per brand, case-insensitively (same rule as product types).
  async findDuplicateName(
    brandId: number,
    name: string,
    excludeId?: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_product.findFirst({
      where: {
        brand_id: brandId,
        name: { equals: name, mode: 'insensitive' },
        ...(excludeId === undefined ? {} : { id: { not: excludeId } }),
      },
      select: { id: true },
    });
  }

  async create(dto: CreateProductDto & { code?: string | null }) {
    return this.prisma.master_product.create({
      data: dto,
    });
  }

  async update(
    id: number,
    dto: UpdateProductDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    try {
      return await db.master_product.update({ where: { id }, data: dto });
    } catch (e) {
      rethrowIfDuplicate(e);
    }
  }

  async updateCode(id: number, code: string) {
    return this.prisma.master_product.update({
      where: { id },
      data: { code },
      include: {
        master_brand: true,
        master_product_group: true,
        master_product_type: true,
        master_packaging_type: true,
        product_order_unit: {
          include: {
            order_unit_type: true,
          },
        },
      },
    });
  }

  // countUsage and update take an optional db, so the guard and the write can share one transaction
  async countUsage(id: number, db: PrismaOrTransaction = this.prisma) {
    const where = { product_id: id };
    const counts = await Promise.all([
      db.order_sheet_items.count({ where }),
      db.order_sheet_product.count({ where }),
      db.vehicle_allocation.count({ where }),
      db.vehicle_allocation_anomaly.count({ where }),
      db.purchase_entry.count({ where }),
      db.distributor_transfer.count({ where }),
    ]);
    return counts.reduce((sum, n) => sum + n, 0);
  }

  async delete(id: number) {
    return this.prisma.master_product.delete({
      where: { id },
    });
  }

  async findConfigurationById(id: number) {
    const product = await this.prisma.master_product.findUnique({
      where: { id },
      include: {
        master_brand: true,

        master_product_group: true,

        master_product_type: true,
        master_packaging_type: true,

        product_order_unit: {
          include: {
            order_unit_type: true,
          },
        },

        product_links: {
          include: {
            distributor: true,

            distributor_rates: {
              orderBy: {
                effective_from: 'desc',
              },
            },

            client_rates: {
              include: {
                master_client: true,
              },
              orderBy: {
                effective_from: 'desc',
              },
            },
          },
        },
      },
    });

    if (!product) {
      return null;
    }

    const [trayRules, procurementRules, distributorProductPriorities] =
      await Promise.all([
        this.prisma.product_tray_rule.findMany({
          where: {
            OR: [
              {
                brand_id: null,
              },
              {
                brand_id: product.brand_id,
              },
            ],

            AND: [
              {
                OR: [
                  { product_group_id: null },
                  { product_group_id: product.product_group_id },
                ],
              },
              {
                OR: [
                  { product_type_id: null },
                  { product_type_id: product.product_type_id },
                ],
              },
              {
                OR: [
                  { packaging_type_id: null },
                  { packaging_type_id: product.packaging_type_id },
                ],
              },
            ],
          },

          include: {
            master_brand: true,
            master_product_group: true,
            master_product_type: true,
            master_packaging_type: true,

            master_tray_type: {
              include: {
                master_brand: true,
              },
            },
          },
        }),

        this.prisma.distributor_procurement_rule.findMany({
          where: {
            brand_id: product.brand_id,
            product_group_id: product.product_group_id,
            category: product.master_product_group.category,
          },

          include: {
            master_distributor: true,
            master_brand: true,
            master_product_group: true,
          },

          orderBy: {
            distributor_id: 'asc',
          },
        }),

        this.prisma.distributor_product_priority.findMany({
          where: {
            product_id: product.id,
          },

          include: {
            group: true,
            distributor: true,
          },

          orderBy: [
            {
              group_id: 'asc',
            },
            {
              priority: 'asc',
            },
          ],
        }),
      ]);

    return {
      ...product,

      procurement_rules: procurementRules,

      distributor_product_priorities: distributorProductPriorities,

      master_product_group: {
        ...product.master_product_group,
        product_tray_rule: trayRules,
      },
    };
  }

  createWithCode(dto: CreateProductDto, buildCode: (id: number) => string) {
    return this.prisma
      .$transaction(async (tx) => {
        const created = await tx.master_product.create({ data: dto });
        return tx.master_product.update({
          where: { id: created.id },
          data: { code: buildCode(created.id) },
          include: {
            master_brand: true,
            master_product_group: true,
            master_product_type: true,
            master_packaging_type: true,
            product_order_unit: { include: { order_unit_type: true } },
          },
        });
      })
      .catch(rethrowIfDuplicate);
  }
}
