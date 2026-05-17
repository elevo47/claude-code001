/**
 * Sales channels supported in the MVP.
 */
export const SALES_PLATFORMS = ['shopify', 'tiktok_shop'] as const;
export type SalesPlatform = (typeof SALES_PLATFORMS)[number];

/**
 * Source platforms supported in the MVP.
 */
export const SOURCE_PLATFORMS = ['1688'] as const;
export type SourcePlatform = (typeof SOURCE_PLATFORMS)[number];

/**
 * Logistics carriers supported in the MVP.
 */
export const LOGISTICS_CARRIERS = ['4px', 'yunexpress'] as const;
export type LogisticsCarrier = (typeof LOGISTICS_CARRIERS)[number];
