import { z } from "zod";

export const createProductSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Product name is required")
    .max(120, "Product name cannot exceed 120 characters"),

  hsn_code: z
    .string()
    .trim()
    .regex(/^[0-9]{4}([0-9]{2}){0,2}$/, "HSN code must be 4, 6 or 8 digits")
    .optional()
    .or(z.literal("")),
  brand_id: z.number().int().positive("Brand is required"),

  product_group_id: z.number().int().positive("Product group is required"),

  product_type_id: z.number().int().positive().optional(),

  packaging_type_id: z.number().int().positive().optional(),

  packaging_size: z
    .number()
    .positive()
    .min(0.01, "Packaging size must be at least 0.01")
    .max(99999999.99)
    .multipleOf(0.01, "At most 2 decimal places"),

  product_order_unit_id: z
    .number()
    .int()
    .positive("Product order unit is required"),

  packaging_unit: z.string().min(1, "Packaging unit is required").max(20), // backend: MaxLength(20)

  gst_percentage: z
    .number()
    .min(0)
    .max(28, "GST percentage cannot exceed 28")
    .multipleOf(0.01, "At most 2 decimal places")
    .default(0),

  is_active: z.boolean().default(true),

  show_by_default: z.boolean().default(false),

  display_order: z.number().int().nullable().optional(),
});

export const updateProductSchema = createProductSchema.partial();

export type CreateProductFormData = z.infer<typeof createProductSchema>;

export type UpdateProductFormData = z.infer<typeof updateProductSchema>;
