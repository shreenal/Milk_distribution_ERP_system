export const MAX_GST_PERCENTAGE = 28;
export const PRODUCT_CODE_PREFIX = 'PRD';
export const PRODUCT_CODE_LENGTH = 6;

/** Display label, unique per brand (mirrors the @@unique in schema.prisma). */
export const PRODUCT_NAME_MAX_LENGTH = 120;

/** HSN is a GST tax classification: 4, 6 or 8 digits, never unique (PG-13). */
export const HSN_CODE_REGEX = /^[0-9]{4}([0-9]{2}){0,2}$/;
export const HSN_CODE_MESSAGE =
  'HSN code must be 4, 6 or 8 digits. Leave it empty if you do not use HSN.';

export enum ProductConfigurationStatus {
  READY = 'READY',
  PARTIAL = 'PARTIAL',
  UNCONFIGURED = 'UNCONFIGURED',
}
